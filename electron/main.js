/**
 * Electron Main Process
 *
 * Starts the local Express server only after a real Storyboard Tool project
 * has been opened or created.
 */

const { app, BrowserWindow, shell, dialog, ipcMain } = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');

let mainWindow = null;
let serverProcess = null;
let intentionalServerStop = false;

const SERVER_PORT = process.env.PORT || 3765;
const isDev = process.env.NODE_ENV === 'development';

const DEFAULT_STORYBOARD = {
  version: 1,
  gridConfig: {
    columns: 10,
    layout: 'fixed',
    totalSlots: 50
  },
  cards: []
};

const DEFAULT_COLLECTION = {
  version: 1,
  items: []
};

function getConfigPath() {
  return path.join(app.getPath('userData'), 'desktop-config.json');
}

function readDesktopConfig() {
  try {
    return JSON.parse(fs.readFileSync(getConfigPath(), 'utf8'));
  } catch {
    return {};
  }
}

function writeDesktopConfig(config) {
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(getConfigPath(), JSON.stringify(config, null, 2));
}

function validateProjectDir(projectDir) {
  const storyboardFile = path.join(projectDir, 'storyboard-data.json');
  if (!fs.existsSync(storyboardFile)) {
    return {
      valid: false,
      error: 'Choose the project folder itself. It must contain storyboard-data.json.'
    };
  }

  try {
    const data = JSON.parse(fs.readFileSync(storyboardFile, 'utf8'));
    if (!Array.isArray(data.cards)) {
      return { valid: false, error: 'storyboard-data.json is missing its cards array.' };
    }
  } catch (err) {
    return { valid: false, error: `storyboard-data.json could not be read: ${err.message}` };
  }

  return { valid: true };
}

function getConfiguredProject() {
  const config = readDesktopConfig();
  if (!config.projectsDir || !config.activeProject) {
    return null;
  }

  const projectDir = path.join(config.projectsDir, config.activeProject);
  if (!validateProjectDir(projectDir).valid) {
    return null;
  }

  return {
    projectsDir: config.projectsDir,
    activeProject: config.activeProject,
    projectDir
  };
}

function findProjectCandidates(selectedDir) {
  try {
    return fs.readdirSync(selectedDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory())
      .map(entry => path.join(selectedDir, entry.name))
      .filter(dir => validateProjectDir(dir).valid);
  } catch {
    return [];
  }
}

function sanitizeProjectName(name) {
  return String(name || '')
    .trim()
    .replace(/[<>:"/\\|?*]/g, '-')
    .replace(/\s+/g, '_');
}

function hasLaunchProject() {
  return Boolean(process.env.PROJECTS_DIR && process.env.STORYBOARD_PROJECT) || Boolean(getConfiguredProject());
}

function getServerPath() {
  if (isDev) {
    return path.join(__dirname, '..', 'server.js');
  }
  return path.join(process.resourcesPath, 'app', 'server.js');
}

function getWelcomePath() {
  return path.join(__dirname, 'welcome.html');
}

function getProjectsDir() {
  if (process.env.PROJECTS_DIR) {
    return process.env.PROJECTS_DIR;
  }

  const configuredProject = getConfiguredProject();
  if (configuredProject) {
    return configuredProject.projectsDir;
  }

  return null;
}

function getActiveProjectName() {
  if (process.env.STORYBOARD_PROJECT) {
    return process.env.STORYBOARD_PROJECT;
  }

  const configuredProject = getConfiguredProject();
  return configuredProject?.activeProject || null;
}

function createProjectFiles(projectDir, initialSlots = 50) {
  const slots = Math.max(0, Math.min(500, parseInt(initialSlots, 10) || 50));
  const storyboard = {
    ...DEFAULT_STORYBOARD,
    gridConfig: {
      ...DEFAULT_STORYBOARD.gridConfig,
      totalSlots: slots
    }
  };

  fs.mkdirSync(path.join(projectDir, 'shots'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'assets', 'images'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'assets', 'videos'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'characters'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'locations'), { recursive: true });
  fs.mkdirSync(path.join(projectDir, 'objects'), { recursive: true });
  fs.writeFileSync(path.join(projectDir, 'storyboard-data.json'), JSON.stringify(storyboard, null, 2));
  fs.writeFileSync(path.join(projectDir, 'characters-data.json'), JSON.stringify(DEFAULT_COLLECTION, null, 2));
  fs.writeFileSync(path.join(projectDir, 'locations-data.json'), JSON.stringify(DEFAULT_COLLECTION, null, 2));
  fs.writeFileSync(path.join(projectDir, 'objects-data.json'), JSON.stringify(DEFAULT_COLLECTION, null, 2));
  fs.writeFileSync(path.join(projectDir, 'shares.json'), JSON.stringify({ shares: [] }, null, 2));
}

function startServer() {
  return new Promise((resolve, reject) => {
    const serverPath = getServerPath();
    const projectsDir = getProjectsDir();
    const activeProject = getActiveProjectName();

    if (!projectsDir || !activeProject) {
      reject(new Error('No Storyboard Tool project is selected.'));
      return;
    }

    console.log('[Electron] Starting server...');
    console.log('[Electron] Server path:', serverPath);
    console.log('[Electron] Projects dir:', projectsDir);
    console.log('[Electron] Active project:', activeProject);

    const env = {
      ...process.env,
      PORT: SERVER_PORT,
      PROJECTS_DIR: projectsDir,
      STORYBOARD_PROJECT: activeProject,
      ELECTRON_MODE: 'true',
      DISABLE_AUTH: process.env.DISABLE_AUTH || 'true'
    };

    const nodeExecutable = isDev ? 'node' : process.execPath;
    const nodeEnv = isDev ? env : { ...env, ELECTRON_RUN_AS_NODE: '1' };

    serverProcess = spawn(nodeExecutable, ['-r', 'dotenv/config', serverPath], {
      env: nodeEnv,
      stdio: ['pipe', 'pipe', 'pipe'],
      cwd: path.dirname(serverPath)
    });

    let serverStarted = false;

    serverProcess.stdout.on('data', (data) => {
      const output = data.toString();
      console.log('[Server]', output.trim());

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
      const wasIntentional = intentionalServerStop;
      intentionalServerStop = false;

      if (mainWindow && !wasIntentional) {
        dialog.showErrorBox('Server Error', 'The server process has stopped unexpectedly.');
        loadWelcome();
      }
    });

    setTimeout(() => {
      if (!serverStarted) {
        resolve();
      }
    }, 5000);
  });
}

function stopServer() {
  return new Promise((resolve) => {
    if (!serverProcess) {
      resolve();
      return;
    }

    console.log('[Electron] Stopping server...');
    intentionalServerStop = true;
    const processToStop = serverProcess;
    processToStop.once('close', resolve);
    processToStop.kill('SIGTERM');
    setTimeout(resolve, 3000);
  });
}

async function restartServer() {
  await stopServer();
  await startServer();
  loadApp();
}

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
    }
  });

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1')) {
      return { action: 'allow' };
    }
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function loadWelcome() {
  if (mainWindow) {
    mainWindow.loadFile(getWelcomePath());
  }
}

function loadApp() {
  if (mainWindow) {
    mainWindow.loadURL(`http://localhost:${SERVER_PORT}`);
  }
}

async function activateProject(projectDir) {
  const validation = validateProjectDir(projectDir);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const projectsDir = path.dirname(projectDir);
  const activeProject = path.basename(projectDir);
  const config = readDesktopConfig();
  writeDesktopConfig({ ...config, projectsDir, activeProject });
  await restartServer();

  return { success: true, projectsDir, activeProject, projectDir };
}

ipcMain.handle('reveal-path', async (event, filePath) => {
  if (!filePath || typeof filePath !== 'string') {
    return { success: false, error: 'Invalid file path' };
  }

  if (!fs.existsSync(filePath)) {
    return { success: false, error: 'File not found' };
  }

  shell.showItemInFolder(filePath);
  return { success: true };
});

ipcMain.handle('get-projects-dir', async () => ({
  projectsDir: getProjectsDir(),
  activeProject: getActiveProjectName()
}));

ipcMain.handle('choose-projects-dir', async () => {
  if (!mainWindow) {
    return { success: false, error: 'Main window is not ready' };
  }

  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Open Storyboard Project Folder',
    properties: ['openDirectory']
  });

  if (result.canceled || !result.filePaths[0]) {
    return { success: false, canceled: true };
  }

  const projectDir = result.filePaths[0];
  const validation = validateProjectDir(projectDir);
  if (!validation.valid) {
    const candidates = findProjectCandidates(projectDir);
    if (candidates.length === 1) {
      return activateProject(candidates[0]);
    }
    if (candidates.length > 1) {
      return {
        success: false,
        error: `That folder contains multiple projects. Open one project folder inside it, for example: ${path.basename(candidates[0])}.`
      };
    }
    return { success: false, error: validation.error };
  }

  return activateProject(projectDir);
});

ipcMain.handle('create-storyboard-project', async (event, { name, initialSlots } = {}) => {
  if (!mainWindow) {
    return { success: false, error: 'Main window is not ready' };
  }

  const safeName = sanitizeProjectName(name);
  if (!safeName) {
    return { success: false, error: 'Project name is required.' };
  }

  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose Where To Create The Project',
    properties: ['openDirectory', 'createDirectory']
  });

  if (result.canceled || !result.filePaths[0]) {
    return { success: false, canceled: true };
  }

  const projectDir = path.join(result.filePaths[0], safeName);
  if (fs.existsSync(projectDir)) {
    return { success: false, error: `A folder named ${safeName} already exists there.` };
  }

  createProjectFiles(projectDir, initialSlots);
  return activateProject(projectDir);
});

app.whenReady().then(async () => {
  try {
    createWindow();
    if (hasLaunchProject()) {
      await startServer();
      loadApp();
    } else {
      loadWelcome();
    }
  } catch (err) {
    console.error('[Electron] Failed to initialize:', err);
    dialog.showErrorBox('Startup Error', `Failed to start the application:\n${err.message}`);
    loadWelcome();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
      if (hasLaunchProject()) {
        startServer().then(loadApp).catch(loadWelcome);
      } else {
        loadWelcome();
      }
    }
  });
});

app.on('window-all-closed', () => {
  stopServer();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('before-quit', () => {
  stopServer();
});

process.on('uncaughtException', (err) => {
  console.error('[Electron] Uncaught exception:', err);
  stopServer();
});
