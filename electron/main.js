/**
 * Electron Main Process
 *
 * This is the entry point for the Electron desktop app.
 * It spawns the Express server and opens a browser window.
 */

const { app, BrowserWindow, shell, dialog } = require('electron');
const path = require('path');
const { spawn } = require('child_process');

// Keep references to prevent garbage collection
let mainWindow = null;
let serverProcess = null;

// Configuration
const SERVER_PORT = process.env.PORT || 3000;
const isDev = process.env.NODE_ENV === 'development';

/**
 * Get the path to the server.js file
 * In development: relative to project root
 * In production: inside the app resources
 */
function getServerPath() {
  if (isDev) {
    return path.join(__dirname, '..', 'server.js');
  }
  // In production, the server is bundled with the app
  return path.join(process.resourcesPath, 'app', 'server.js');
}

/**
 * Get the path to the projects directory
 * Users can override this via environment variable
 */
function getProjectsDir() {
  if (process.env.PROJECTS_DIR) {
    return process.env.PROJECTS_DIR;
  }

  if (isDev) {
    return path.join(__dirname, '..', '..', 'Storyboard_Projects');
  }

  // In production, use a folder next to the executable or in user's documents
  const userDataPath = app.getPath('userData');
  return path.join(userDataPath, 'Storyboard_Projects');
}

/**
 * Start the Express server as a child process
 */
function startServer() {
  return new Promise((resolve, reject) => {
    const serverPath = getServerPath();
    const projectsDir = getProjectsDir();

    console.log('[Electron] Starting server...');
    console.log('[Electron] Server path:', serverPath);
    console.log('[Electron] Projects dir:', projectsDir);

    // Environment variables for the server
    const env = {
      ...process.env,
      PORT: SERVER_PORT,
      PROJECTS_DIR: projectsDir,
      ELECTRON_MODE: 'true',
      // Disable Clerk auth in local mode (optional - can be enabled if needed)
      DISABLE_AUTH: process.env.DISABLE_AUTH || 'true'
    };

    serverProcess = spawn('node', ['-r', 'dotenv/config', serverPath], {
      env,
      stdio: ['pipe', 'pipe', 'pipe'],
      cwd: path.dirname(serverPath)
    });

    let serverStarted = false;

    serverProcess.stdout.on('data', (data) => {
      const output = data.toString();
      console.log('[Server]', output.trim());

      // Detect when server is ready
      if (output.includes('listening') || output.includes('Server running')) {
        serverStarted = true;
        resolve();
      }
    });

    serverProcess.stderr.on('data', (data) => {
      console.error('[Server Error]', data.toString().trim());
    });

    serverProcess.on('error', (err) => {
      console.error('[Electron] Failed to start server:', err);
      reject(err);
    });

    serverProcess.on('close', (code) => {
      console.log('[Electron] Server process exited with code:', code);
      serverProcess = null;

      // If server crashes, quit the app
      if (mainWindow) {
        dialog.showErrorBox('Server Error', 'The server process has stopped unexpectedly.');
        app.quit();
      }
    });

    // Timeout if server doesn't start
    setTimeout(() => {
      if (!serverStarted) {
        // Try anyway - server might be ready without our detection
        resolve();
      }
    }, 5000);
  });
}

/**
 * Stop the Express server
 */
function stopServer() {
  if (serverProcess) {
    console.log('[Electron] Stopping server...');
    serverProcess.kill('SIGTERM');
    serverProcess = null;
  }
}

/**
 * Create the main browser window
 */
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 800,
    minHeight: 600,
    title: 'Storyboard Tool',
    icon: path.join(__dirname, 'icons', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    },
    // Modern frameless look (optional - comment out for native title bar)
    // frame: false,
    // titleBarStyle: 'hiddenInset'
  });

  // Load the app
  mainWindow.loadURL(`http://localhost:${SERVER_PORT}`);

  // Open DevTools in development
  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  // Handle external links - open in default browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://localhost') || url.startsWith(`http://127.0.0.1`)) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

/**
 * App lifecycle events
 */
app.whenReady().then(async () => {
  try {
    await startServer();
    createWindow();
  } catch (err) {
    console.error('[Electron] Failed to initialize:', err);
    dialog.showErrorBox('Startup Error', `Failed to start the application:\n${err.message}`);
    app.quit();
  }

  app.on('activate', () => {
    // macOS: re-create window when dock icon is clicked
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  stopServer();
  // On macOS, apps typically stay open until Cmd+Q
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopServer();
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  console.error('[Electron] Uncaught exception:', err);
  stopServer();
});
