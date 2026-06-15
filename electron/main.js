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
const crypto = require('crypto');
const os = require('os');
const { clearStoryboardPorts, normalizePorts } = require('./port-cleanup');

const APP_DISPLAY_NAME = 'Storyboard Tool';
const LEGACY_USER_DATA_NAME = 'castlevania-storyboard';
const CONFIG_FILENAME = 'desktop-config.json';
const DEFAULT_AGENT_TYPE = 'Agent';

app.setName(APP_DISPLAY_NAME);
app.setPath('userData', path.join(app.getPath('appData'), APP_DISPLAY_NAME));

let mainWindow = null;
let serverProcess = null;
let intentionalServerStop = false;

const SERVER_PORT = process.env.PORT || 3765;
const isDev = process.env.NODE_ENV === 'development';

function shouldClearStoryboardPortsOnStart() {
  if (process.env.STORYBOARD_CLEAR_PORTS_ON_START === 'true') return true;
  if (process.env.STORYBOARD_DISABLE_PORT_CLEANUP === 'true') return false;
  return isDev;
}

function getStoryboardPortsToClear() {
  const configuredPorts = process.env.STORYBOARD_CLEAR_PORTS || String(SERVER_PORT);
  return normalizePorts(String(configuredPorts).split(',').map(port => port.trim()));
}

async function clearStoryboardPortsForDevLaunch() {
  if (!shouldClearStoryboardPortsOnStart()) {
    return;
  }

  try {
    await clearStoryboardPorts({
      ports: getStoryboardPortsToClear(),
      skipPids: serverProcess?.pid ? [serverProcess.pid] : [],
      logger: console
    });
  } catch (err) {
    console.warn('[Port cleanup] Unable to inspect Storyboard Tool port:', err.message);
  }
}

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
  return path.join(app.getPath('userData'), CONFIG_FILENAME);
}

function getLegacyConfigPath() {
  return path.join(app.getPath('appData'), LEGACY_USER_DATA_NAME, CONFIG_FILENAME);
}

function migrateLegacyDesktopConfig() {
  const configPath = getConfigPath();
  const legacyConfigPath = getLegacyConfigPath();

  if (fs.existsSync(configPath) || !fs.existsSync(legacyConfigPath)) {
    return;
  }

  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.copyFileSync(legacyConfigPath, configPath);
  console.log('[Electron] Migrated desktop config from:', legacyConfigPath);
}

function readDesktopConfig() {
  migrateLegacyDesktopConfig();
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

function generateAgentApiToken() {
  return crypto.randomBytes(32)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function generatePairingCode() {
  return crypto.randomBytes(5)
    .toString('base64')
    .replace(/\+/g, 'A')
    .replace(/\//g, 'B')
    .replace(/=+$/g, '')
    .slice(0, 8)
    .toUpperCase()
    .replace(/(.{4})/, '$1-');
}

function hashAgentSecret(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function normalizeAgentLabel(value, fallback) {
  const label = typeof value === 'string' ? value.trim() : '';
  return (label || fallback).slice(0, 80);
}

function inferAgentType(agent) {
  const explicitType = normalizeAgentLabel(agent.type || agent.agentType || agent.kind, '');
  if (explicitType) {
    return explicitType;
  }

  const name = typeof agent.name === 'string' ? agent.name.trim() : '';
  if (name.toLowerCase() === 'openclaw') {
    return 'OpenClaw';
  }

  if (name.toLowerCase() === 'existing agent') {
    return 'Imported Token';
  }

  return DEFAULT_AGENT_TYPE;
}

function normalizeAgentRecord(agent) {
  if (!agent || typeof agent !== 'object') {
    return null;
  }

  const tokenHash = typeof agent.tokenHash === 'string' && agent.tokenHash
    ? agent.tokenHash
    : (typeof agent.token === 'string' && agent.token ? hashAgentSecret(agent.token) : '');

  if (!tokenHash) {
    return null;
  }

  return {
    id: typeof agent.id === 'string' && agent.id ? agent.id : crypto.randomUUID(),
    name: normalizeAgentLabel(agent.name, 'Agent'),
    type: inferAgentType(agent),
    tokenHash,
    createdAt: typeof agent.createdAt === 'string' ? agent.createdAt : new Date().toISOString(),
    lastUsedAt: typeof agent.lastUsedAt === 'string' ? agent.lastUsedAt : null,
    revokedAt: typeof agent.revokedAt === 'string' ? agent.revokedAt : null
  };
}

function normalizeAgentApiConfig(config = readDesktopConfig()) {
  const savedConfig = config.agentApi && typeof config.agentApi === 'object' ? config.agentApi : {};
  const legacyToken = typeof savedConfig.token === 'string' && savedConfig.token.trim()
    ? savedConfig.token.trim()
    : '';
  const agents = Array.isArray(savedConfig.agents)
    ? savedConfig.agents.map(normalizeAgentRecord).filter(Boolean)
    : [];
  const activeAgents = agents.filter(agent => !agent.revokedAt);

  if (legacyToken && !activeAgents.some(agent => agent.tokenHash === hashAgentSecret(legacyToken))) {
    activeAgents.push({
      id: crypto.randomUUID(),
      name: 'Existing Agent',
      type: 'Imported Token',
      tokenHash: hashAgentSecret(legacyToken),
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      revokedAt: null
    });
  }

  const enabled = typeof savedConfig.enabled === 'boolean'
    ? savedConfig.enabled
    : (typeof savedConfig.lanMode === 'boolean' ? savedConfig.lanMode : false);
  const host = typeof savedConfig.host === 'string' && savedConfig.host.trim()
    ? savedConfig.host.trim()
    : '0.0.0.0';
  const pairing = savedConfig.pairing && typeof savedConfig.pairing === 'object'
    ? savedConfig.pairing
    : null;

  return { enabled, host, agents: activeAgents, pairing };
}

function ensureAgentApiConfig() {
  const config = readDesktopConfig();
  const agentApi = normalizeAgentApiConfig(config);

  if (
    !config.agentApi ||
    config.agentApi.enabled !== agentApi.enabled ||
    config.agentApi.host !== agentApi.host ||
    config.agentApi.token ||
    JSON.stringify(config.agentApi.agents || []) !== JSON.stringify(agentApi.agents) ||
    JSON.stringify(config.agentApi.pairing || null) !== JSON.stringify(agentApi.pairing || null)
  ) {
    writeDesktopConfig({ ...config, agentApi });
  }

  return agentApi;
}

function updateAgentApiConfig(updater) {
  const config = readDesktopConfig();
  const current = normalizeAgentApiConfig(config);
  const agentApi = updater(current) || current;
  writeDesktopConfig({ ...config, agentApi });
  return agentApi;
}

function readBooleanEnv(value) {
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  return null;
}

function getAgentRuntimeConfig() {
  const savedAgentApi = ensureAgentApiConfig();
  const useEnvAgentConfig = process.env.STORYBOARD_USE_ENV_AGENT_CONFIG === 'true';
  const envLanMode = useEnvAgentConfig ? readBooleanEnv(process.env.AGENT_LAN_MODE) : null;
  const enabled = envLanMode === null ? savedAgentApi.enabled : envLanMode;
  const explicitHost = useEnvAgentConfig ? (process.env.STORYBOARD_HOST || process.env.HOST) : '';
  const host = explicitHost || (enabled ? savedAgentApi.host : '127.0.0.1');

  return { enabled, host };
}

function getLanAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  Object.entries(interfaces).forEach(([name, entries]) => {
    const loweredName = name.toLowerCase();
    if (
      loweredName.includes('vethernet') ||
      loweredName.includes('virtualbox') ||
      loweredName.includes('vmware') ||
      loweredName.includes('docker') ||
      loweredName.includes('loopback')
    ) {
      return;
    }

    (entries || []).forEach(entry => {
      if (entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.')) {
        addresses.push({ name, address: entry.address });
      }
    });
  });

  return addresses.sort((a, b) => {
    const score = item => {
      if (item.address.startsWith('192.168.') || item.address.startsWith('10.') || /^172\.(1[6-9]|2\d|3[0-1])\./.test(item.address)) {
        return 0;
      }
      if (item.name.toLowerCase().includes('tailscale') || item.address.startsWith('100.')) {
        return 1;
      }
      return 2;
    };
    return score(a) - score(b);
  });
}

function sanitizeAgentApiConfig(agentApi = ensureAgentApiConfig()) {
  const activePairing = agentApi.pairing && Date.parse(agentApi.pairing.expiresAt) > Date.now()
    ? {
        createdAt: agentApi.pairing.createdAt,
        expiresAt: agentApi.pairing.expiresAt
      }
    : null;

  return {
    enabled: agentApi.enabled,
    host: agentApi.host,
    port: Number(SERVER_PORT),
    configPath: getConfigPath(),
    legacyConfigPath: getLegacyConfigPath(),
    lanAddresses: getLanAddresses(),
    pairing: activePairing,
    agents: agentApi.agents
      .filter(agent => !agent.revokedAt)
      .map(agent => ({
        id: agent.id,
        name: agent.name,
        type: agent.type,
        createdAt: agent.createdAt,
        lastUsedAt: agent.lastUsedAt,
        revokedAt: null,
        active: true
      }))
      .sort((a, b) => {
        const aCreated = Date.parse(a.createdAt) || 0;
        const bCreated = Date.parse(b.createdAt) || 0;
        return bCreated - aCreated;
      })
  };
}

function normalizePairingCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function createPairingSession() {
  const code = generatePairingCode();
  const normalizedCode = normalizePairingCode(code);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 2 * 60 * 1000);

  updateAgentApiConfig(agentApi => ({
    ...agentApi,
    pairing: {
      codeHash: hashAgentSecret(normalizedCode),
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString()
    }
  }));

  return {
    code,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString()
  };
}

function clearPairingSession() {
  return updateAgentApiConfig(agentApi => ({ ...agentApi, pairing: null }));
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

async function startServer() {
  const serverPath = getServerPath();
  const projectsDir = getProjectsDir();
  const activeProject = getActiveProjectName();

  if (!projectsDir || !activeProject) {
    throw new Error('No Storyboard Tool project is selected.');
  }

  await clearStoryboardPortsForDevLaunch();

  return new Promise((resolve, reject) => {
    console.log('[Electron] Starting server...');
    console.log('[Electron] Server path:', serverPath);
    console.log('[Electron] Projects dir:', projectsDir);
    console.log('[Electron] Active project:', activeProject);

    const agentRuntimeConfig = getAgentRuntimeConfig();
    console.log('[Electron] Agent LAN mode:', agentRuntimeConfig.enabled ? 'enabled' : 'disabled');
    console.log('[Electron] Agent API host:', agentRuntimeConfig.host);

    const env = {
      ...process.env,
      PORT: SERVER_PORT,
      PROJECTS_DIR: projectsDir,
      STORYBOARD_PROJECT: activeProject,
      AGENT_API_CONFIG_PATH: getConfigPath(),
      AGENT_API_ENABLED: String(agentRuntimeConfig.enabled),
      AGENT_LAN_MODE: String(agentRuntimeConfig.enabled),
      STORYBOARD_HOST: agentRuntimeConfig.host,
      AGENT_API_TOKEN: process.env.STORYBOARD_USE_ENV_AGENT_CONFIG === 'true' ? (process.env.AGENT_API_TOKEN || '') : '',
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

ipcMain.handle('get-agent-access', async () => ({
  success: true,
  agentAccess: sanitizeAgentApiConfig()
}));

ipcMain.handle('set-agent-access', async (event, { enabled } = {}) => {
  const nextEnabled = Boolean(enabled);
  const before = ensureAgentApiConfig();

  updateAgentApiConfig(agentApi => ({
    ...agentApi,
    enabled: nextEnabled,
    host: nextEnabled ? '0.0.0.0' : agentApi.host,
    pairing: nextEnabled ? agentApi.pairing : null
  }));

  if (serverProcess && before.enabled !== nextEnabled) {
    await restartServer();
  }

  return {
    success: true,
    agentAccess: sanitizeAgentApiConfig()
  };
});

ipcMain.handle('start-agent-pairing', async () => {
  const agentApi = ensureAgentApiConfig();
  if (!agentApi.enabled) {
    return {
      success: false,
      error: 'Enable local network agents before starting pairing.'
    };
  }

  const pairing = createPairingSession();
  return {
    success: true,
    pairing,
    agentAccess: sanitizeAgentApiConfig()
  };
});

ipcMain.handle('cancel-agent-pairing', async () => ({
  success: true,
  agentAccess: sanitizeAgentApiConfig(clearPairingSession())
}));

ipcMain.handle('revoke-agent-token', async (event, { id } = {}) => {
  if (!id || typeof id !== 'string') {
    return { success: false, error: 'Agent id is required.' };
  }

  let found = false;
  const agentApi = updateAgentApiConfig(config => ({
    ...config,
    agents: config.agents.filter(agent => {
      if (agent.id === id) {
        found = true;
        return false;
      }
      return true;
    })
  }));

  if (!found) {
    return { success: false, error: 'Agent not found.' };
  }

  return {
    success: true,
    agentAccess: sanitizeAgentApiConfig(agentApi)
  };
});

ipcMain.handle('rotate-agent-token', async (event, { id } = {}) => {
  if (!id || typeof id !== 'string') {
    return { success: false, error: 'Agent id is required.' };
  }

  const token = generateAgentApiToken();
  let found = false;
  const agentApi = updateAgentApiConfig(config => ({
    ...config,
    agents: config.agents.map(agent => {
      if (agent.id !== id) {
        return agent;
      }
      found = true;
      return {
        ...agent,
        tokenHash: hashAgentSecret(token),
        revokedAt: null
      };
    })
  }));

  if (!found) {
    return { success: false, error: 'Agent not found.' };
  }

  return {
    success: true,
    token,
    agentAccess: sanitizeAgentApiConfig(agentApi)
  };
});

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
