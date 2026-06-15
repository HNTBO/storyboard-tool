const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const { execFile } = require('child_process');
const { promisify } = require('util');

const execFileAsync = promisify(execFile);

// ============ FILE WRITE LOCKS ============
// Prevents concurrent writes to the same JSON file which can cause corruption

class FileLock {
  constructor() {
    this.locks = new Map(); // filepath -> Promise
  }

  async acquire(filepath) {
    // Wait for any existing lock on this file
    while (this.locks.has(filepath)) {
      await this.locks.get(filepath);
    }

    // Create a new lock (a promise that resolves when released)
    let releaseFn;
    const lockPromise = new Promise(resolve => {
      releaseFn = resolve;
    });
    this.locks.set(filepath, lockPromise);

    return releaseFn;
  }

  release(filepath, releaseFn) {
    this.locks.delete(filepath);
    releaseFn();
  }
}

const fileLock = new FileLock();

// Authentication
const { setupClerkMiddleware, protectApiRoutes, getUserId } = require('./middleware/clerk-auth');

const app = express();
const PORT = process.env.PORT || 3765;
const AGENT_LAN_MODE = process.env.AGENT_LAN_MODE === 'true';
const AGENT_API_TOKEN = process.env.AGENT_API_TOKEN || '';
const AGENT_API_CONFIG_PATH = process.env.AGENT_API_CONFIG_PATH || '';
const AGENT_API_ENABLED = process.env.AGENT_API_ENABLED === 'true' || AGENT_LAN_MODE || Boolean(AGENT_API_TOKEN);
const AGENT_ALLOWED_ORIGIN = process.env.AGENT_ALLOWED_ORIGIN || '';
const SERVER_HOST = process.env.STORYBOARD_HOST || process.env.HOST || (AGENT_LAN_MODE ? '0.0.0.0' : '127.0.0.1');

// ============ MULTI-PROJECT CONFIGURATION ============

// Projects directory (sibling to app folder)
const PROJECTS_DIR = process.env.PROJECTS_DIR || path.join(__dirname, '..', 'Storyboard_Projects');

// Active project (can be set via environment variable)
let activeProject = process.env.STORYBOARD_PROJECT || 'Castlevania';

// Dynamic paths based on active project
function getProjectDir() {
  return path.join(PROJECTS_DIR, activeProject);
}

function getShotsDir() {
  return path.join(getProjectDir(), 'shots');
}

function getAssetsDir(projectDir = getProjectDir()) {
  return path.join(projectDir, 'assets');
}

function getBackupsDir() {
  return path.join(getProjectDir(), 'backups');
}

function getStoryboardFile() {
  return path.join(getProjectDir(), 'storyboard-data.json');
}

function getSharesFile() {
  return path.join(getProjectDir(), 'shares.json');
}

function getCharactersDir() {
  return path.join(getProjectDir(), 'characters');
}

function getLocationsDir() {
  return path.join(getProjectDir(), 'locations');
}

function getObjectsDir() {
  return path.join(getProjectDir(), 'objects');
}

function getCharactersDataFile() {
  return path.join(getProjectDir(), 'characters-data.json');
}

function getLocationsDataFile() {
  return path.join(getProjectDir(), 'locations-data.json');
}

function getObjectsDataFile() {
  return path.join(getProjectDir(), 'objects-data.json');
}

function getBearerToken(req) {
  const authorization = req.get('authorization') || '';
  if (!authorization.toLowerCase().startsWith('bearer ')) {
    return null;
  }
  return authorization.slice(7).trim();
}

function hashAgentSecret(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function normalizeAgentLabel(value, fallback) {
  const label = typeof value === 'string' ? value.trim() : '';
  return (label || fallback).slice(0, 80);
}

function inferRequestedAgentType(name, type) {
  const requestedType = normalizeAgentLabel(type, '');
  if (requestedType) {
    return requestedType;
  }

  if (typeof name === 'string' && name.trim().toLowerCase() === 'openclaw') {
    return 'OpenClaw';
  }

  return 'Agent';
}

function normalizePairingCode(code) {
  return String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function readAgentDesktopConfig() {
  if (!AGENT_API_CONFIG_PATH) {
    return null;
  }

  try {
    return JSON.parse(fsSync.readFileSync(AGENT_API_CONFIG_PATH, 'utf8'));
  } catch {
    return null;
  }
}

function writeAgentDesktopConfig(config) {
  if (!AGENT_API_CONFIG_PATH) {
    return false;
  }

  fsSync.mkdirSync(path.dirname(AGENT_API_CONFIG_PATH), { recursive: true });
  fsSync.writeFileSync(AGENT_API_CONFIG_PATH, JSON.stringify(config, null, 2));
  return true;
}

function getAgentApiConfig() {
  const desktopConfig = readAgentDesktopConfig();
  const agentApi = desktopConfig?.agentApi && typeof desktopConfig.agentApi === 'object'
    ? desktopConfig.agentApi
    : null;

  if (agentApi) {
    const agents = Array.isArray(agentApi.agents)
      ? agentApi.agents.filter(agent => agent && !agent.revokedAt)
      : [];

    return {
      desktopConfig,
      enabled: agentApi.enabled === true,
      agents,
      pairing: agentApi.pairing && typeof agentApi.pairing === 'object' ? agentApi.pairing : null
    };
  }

  return {
    desktopConfig: null,
    enabled: AGENT_API_ENABLED,
    agents: [],
    pairing: null
  };
}

function constantTimeEqual(a, b) {
  if (!a || !b) {
    return false;
  }

  const expected = Buffer.from(a);
  const actual = Buffer.from(b);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function findValidAgentToken(token) {
  if (!token) {
    return null;
  }

  const agentApi = getAgentApiConfig();
  if (!agentApi.enabled) {
    return null;
  }

  const tokenHash = hashAgentSecret(token);
  const agent = agentApi.agents.find(item => {
    return item &&
      !item.revokedAt &&
      typeof item.tokenHash === 'string' &&
      constantTimeEqual(item.tokenHash, tokenHash);
  });

  if (agent) {
    return { source: 'config', agent, agentApi };
  }

  if (AGENT_API_TOKEN && constantTimeEqual(AGENT_API_TOKEN, token)) {
    return {
      source: 'env',
      agent: {
        id: 'env-token',
        name: 'Environment Token',
        type: 'Manual Config'
      },
      agentApi
    };
  }

  return null;
}

function updateAgentLastUsed(agentMatch) {
  if (!agentMatch || agentMatch.source !== 'config' || !agentMatch.agentApi.desktopConfig) {
    return;
  }

  const now = new Date().toISOString();
  const desktopConfig = agentMatch.agentApi.desktopConfig;
  const agentApi = desktopConfig.agentApi || {};
  agentApi.agents = (agentApi.agents || []).map(agent => {
    if (agent.id !== agentMatch.agent.id) {
      return agent;
    }
    return { ...agent, lastUsedAt: now };
  });
  writeAgentDesktopConfig({ ...desktopConfig, agentApi });
}

function attachAgentApiRequest(req, agentMatch) {
  req.agentApi = {
    source: agentMatch.source,
    agent: {
      id: agentMatch.agent.id,
      name: agentMatch.agent.name,
      type: agentMatch.agent.type || inferRequestedAgentType(agentMatch.agent.name, '')
    }
  };
  updateAgentLastUsed(agentMatch);
}

function authenticateAgentApiRequest(req) {
  const agentApi = getAgentApiConfig();
  if (!agentApi.enabled) {
    return {
      ok: false,
      statusCode: 503,
      error: {
        code: 'AGENT_API_DISABLED',
        message: 'Enable local network agents in Storyboard Tool settings before using the agent API.'
      }
    };
  }

  const token = req.get('x-agent-api-token') || getBearerToken(req);
  const agentMatch = findValidAgentToken(token);
  if (!agentMatch) {
    return {
      ok: false,
      statusCode: 401,
      error: {
        code: 'AGENT_API_UNAUTHORIZED',
        message: 'Pair this agent in Storyboard Tool settings or provide a valid agent token.'
      }
    };
  }

  return { ok: true, agentMatch };
}

function protectApiRoutesOrAgentToken(req, res, next) {
  applyAgentCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  const token = req.get('x-agent-api-token') || getBearerToken(req);
  if (token) {
    const auth = authenticateAgentApiRequest(req);
    if (auth.ok) {
      attachAgentApiRequest(req, auth.agentMatch);
      return next();
    }
  }

  return protectApiRoutes(req, res, next);
}

let crc32Table = null;

function getCrc32Table() {
  if (crc32Table) {
    return crc32Table;
  }

  crc32Table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    crc32Table[n] = c >>> 0;
  }
  return crc32Table;
}

function crc32(buffer) {
  const table = getCrc32Table();
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = table[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosDateTime(date = new Date()) {
  const year = Math.max(1980, date.getFullYear());
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosTime, dosDate };
}

async function listFilesRecursive(rootDir, currentDir = rootDir) {
  const entries = await fs.readdir(currentDir, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      continue;
    }

    const absolutePath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...await listFilesRecursive(rootDir, absolutePath));
    } else if (entry.isFile()) {
      files.push({
        absolutePath,
        relativePath: path.relative(rootDir, absolutePath).split(path.sep).join('/')
      });
    }
  }

  return files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

function buildZipArchive(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuffer = Buffer.from(entry.relativePath, 'utf8');
    const data = entry.data;
    const checksum = crc32(data);
    const { dosTime, dosDate } = getDosDateTime(entry.mtime);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuffer.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuffer, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuffer.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuffer);

    offset += localHeader.length + nameBuffer.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirectory.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, endRecord]);
}

function getAgentSkillDir() {
  return path.join(__dirname, 'openclaw-skills', 'storyboard-tool-api');
}

async function buildAgentSkillBundle() {
  const skillDir = getAgentSkillDir();
  const files = await listFilesRecursive(skillDir);
  const entries = [];

  for (const file of files) {
    const stat = await fs.stat(file.absolutePath);
    entries.push({
      relativePath: `storyboard-tool-api/${file.relativePath}`,
      data: await fs.readFile(file.absolutePath),
      mtime: stat.mtime
    });
  }

  const zip = buildZipArchive(entries);
  return {
    name: 'storyboard-tool-api',
    filename: 'storyboard-tool-api.zip',
    zip,
    sha256: crypto.createHash('sha256').update(zip).digest('hex')
  };
}

async function getAgentSkillMetadata(req) {
  const bundle = await buildAgentSkillBundle();
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  return {
    name: bundle.name,
    filename: bundle.filename,
    archiveUrl: `${baseUrl}/api/agent/skill/${bundle.filename}`,
    sha256: bundle.sha256,
    installRecommended: true,
    requiresUserConfirmation: true,
    installPrompt: 'This pairing response includes the matching Storyboard Tool API skill bundle. Tell the user it is available, ask before installing or replacing a local skill, then download it with the paired token and verify the SHA-256 hash before installation.'
  };
}

function applyAgentCors(req, res) {
  if (!AGENT_ALLOWED_ORIGIN) {
    return;
  }

  const origin = req.get('origin');
  if (origin && origin === AGENT_ALLOWED_ORIGIN) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Agent-Api-Token');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
  }
}

function requireAgentApiToken(req, res, next) {
  applyAgentCors(req, res);

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  const auth = authenticateAgentApiRequest(req);
  if (!auth.ok) {
    return res.status(auth.statusCode).json({
      ok: false,
      error: auth.error
    });
  }

  attachAgentApiRequest(req, auth.agentMatch);
  next();
}

// ============ SHARE TOKEN HELPERS ============

// Generate a 16-character share token
function generateShareToken() {
  return crypto.randomBytes(8).toString('hex');
}

// Read shares for current project
async function readShares() {
  try {
    const data = await fs.readFile(getSharesFile(), 'utf-8');
    return JSON.parse(data);
  } catch {
    return { shares: [] };
  }
}

// Write shares for current project (with lock to prevent concurrent write corruption)
async function writeShares(data) {
  const filepath = getSharesFile();
  const release = await fileLock.acquire(filepath);
  try {
    await fs.writeFile(filepath, JSON.stringify(data, null, 2));
  } finally {
    fileLock.release(filepath, release);
  }
}

// Find project by share token (searches all projects)
async function findProjectByToken(token) {
  try {
    const entries = await fs.readdir(PROJECTS_DIR, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      const sharesFile = path.join(PROJECTS_DIR, entry.name, 'shares.json');
      try {
        const data = await fs.readFile(sharesFile, 'utf-8');
        const shares = JSON.parse(data);
        const share = shares.shares.find(s => s.token === token);
        if (share) {
          // Check expiry if set
          if (share.expiresAt && new Date(share.expiresAt) < new Date()) {
            continue; // Token expired
          }
          return { project: entry.name, share };
        }
      } catch {
        // No shares file or invalid JSON, continue
      }
    }
    return null;
  } catch {
    return null;
  }
}

// Middleware
app.use(express.json());

// Clerk authentication middleware
setupClerkMiddleware(app);

// ============ CONFIG ENDPOINT (PUBLIC) ============

// Public endpoint for frontend to get Clerk publishable key
app.get('/api/config', (req, res) => {
  res.json({
    clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY || null,
  });
});

// ============ READ-ONLY SHARE ROUTE ============

// Serve read-only view for share links
app.get('/share/:token', async (req, res) => {
  const { token } = req.params;
  console.log(`[SHARE] Checking token: ${token}`);
  const result = await findProjectByToken(token);
  console.log(`[SHARE] Result for ${token}:`, result);

  if (!result) {
    console.log(`[SHARE] Token ${token} not found, returning 404`);
    return res.status(404).send(`
      <!DOCTYPE html>
      <html><head><title>Not Found</title></head>
      <body style="font-family: sans-serif; text-align: center; padding: 50px;">
        <h1>Link Not Found</h1>
        <p>This share link is invalid or has expired.</p>
      </body></html>
    `);
  }

  console.log(`[SHARE] Token ${token} valid, serving storyboard.html`);
  // Serve the main page with a flag indicating read-only mode
  res.sendFile(path.join(__dirname, 'public', 'storyboard.html'));
});

// Serve read-only view for share links - Characters page
app.get('/share/:token/characters', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);
  if (!result) {
    return res.status(404).send(`
      <!DOCTYPE html>
      <html><head><title>Not Found</title></head>
      <body style="font-family: sans-serif; text-align: center; padding: 50px;">
        <h1>Link Not Found</h1>
        <p>This share link is invalid or has expired.</p>
      </body></html>
    `);
  }
  res.sendFile(path.join(__dirname, 'public', 'characters.html'));
});

// Serve read-only view for share links - Locations page
app.get('/share/:token/locations', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);
  if (!result) {
    return res.status(404).send(`
      <!DOCTYPE html>
      <html><head><title>Not Found</title></head>
      <body style="font-family: sans-serif; text-align: center; padding: 50px;">
        <h1>Link Not Found</h1>
        <p>This share link is invalid or has expired.</p>
      </body></html>
    `);
  }
  res.sendFile(path.join(__dirname, 'public', 'locations.html'));
});

// Serve read-only view for share links - Objects page
app.get('/share/:token/objects', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);
  if (!result) {
    return res.status(404).send(`
      <!DOCTYPE html>
      <html><head><title>Not Found</title></head>
      <body style="font-family: sans-serif; text-align: center; padding: 50px;">
        <h1>Link Not Found</h1>
        <p>This share link is invalid or has expired.</p>
      </body></html>
    `);
  }
  res.sendFile(path.join(__dirname, 'public', 'objects.html'));
});

// API endpoint to check share token and get project info
app.get('/api/share/:token', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).json({ error: 'Invalid or expired share link' });
  }

  res.json({
    project: result.project,
    shareName: result.share.name,
    readOnly: true
  });
});

// Read-only storyboard endpoint for share views
app.get('/api/share/:token/storyboard', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).json({ error: 'Invalid or expired share link' });
  }

  try {
    const storyboardFile = path.join(PROJECTS_DIR, result.project, 'storyboard-data.json');
    const data = await fs.readFile(storyboardFile, 'utf-8');
    const projectDir = path.join(PROJECTS_DIR, result.project);
    res.json(await addVideoPresenceToStoryboard(ensureStoryboardSlotCoverage(JSON.parse(data)), projectDir));
  } catch (err) {
    console.error('Error reading shared storyboard:', err);
    res.status(500).json({ error: 'Failed to load storyboard' });
  }
});

// Read-only shot details for share views (versioned structure)
app.get('/api/share/:token/shots/:id', async (req, res) => {
  const { token, id } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).json({ error: 'Invalid or expired share link' });
  }

  try {
    const storyboardFile = path.join(PROJECTS_DIR, result.project, 'storyboard-data.json');
    const data = await fs.readFile(storyboardFile, 'utf-8');
    const storyboard = JSON.parse(data);
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotsDir = path.join(PROJECTS_DIR, result.project, 'shots');
    const folderName = getShotFolderName(card);
    const shotDir = path.join(shotsDir, folderName);

    // Get versions (same as authenticated endpoint)
    const versions = await getVersionFolders(shotDir);

    // Get version data for each version
    const projectDir = path.join(PROJECTS_DIR, result.project);
    const versionsData = await Promise.all(
      versions.map(v => getVersionData(shotDir, v, folderName, projectDir))
    );

    // Read notes (stays at root level)
    let notes = '';
    try {
      notes = await fs.readFile(path.join(shotDir, 'notes.md'), 'utf-8');
    } catch { }

    res.json({
      ...card,
      folderName,
      versions: versionsData,
      notes
    });
  } catch (err) {
    console.error('Error getting shared shot:', err);
    res.status(500).json({ error: 'Failed to get shot details' });
  }
});

// Read-only characters endpoint for share views
app.get('/api/share/:token/characters', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).json({ error: 'Invalid or expired share link' });
  }

  try {
    const dataFile = path.join(PROJECTS_DIR, result.project, 'characters-data.json');
    const data = await fs.readFile(dataFile, 'utf-8');
    res.json(JSON.parse(data));
  } catch (err) {
    console.error('Error reading shared characters:', err);
    res.status(500).json({ error: 'Failed to load characters' });
  }
});

// Read-only locations endpoint for share views
app.get('/api/share/:token/locations', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).json({ error: 'Invalid or expired share link' });
  }

  try {
    const dataFile = path.join(PROJECTS_DIR, result.project, 'locations-data.json');
    const data = await fs.readFile(dataFile, 'utf-8');
    res.json(JSON.parse(data));
  } catch (err) {
    console.error('Error reading shared locations:', err);
    res.status(500).json({ error: 'Failed to load locations' });
  }
});

// Read-only objects endpoint for share views
app.get('/api/share/:token/objects', async (req, res) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).json({ error: 'Invalid or expired share link' });
  }

  try {
    const dataFile = path.join(PROJECTS_DIR, result.project, 'objects-data.json');
    const data = await fs.readFile(dataFile, 'utf-8');
    res.json(JSON.parse(data));
  } catch (err) {
    console.error('Error reading shared objects:', err);
    res.status(500).json({ error: 'Failed to load objects' });
  }
});

// ============ API ROUTE PROTECTION ============

// Openclaw/local-agent API. These routes use token auth instead of browser auth
// because the caller is expected to be a local network agent, not a logged-in UI.
app.options('/api/agent/pair', (req, res) => {
  applyAgentCors(req, res);
  res.sendStatus(204);
});

app.post('/api/agent/pair', async (req, res) => {
  applyAgentCors(req, res);

  const agentApi = getAgentApiConfig();
  if (!agentApi.enabled) {
    return res.status(503).json({
      ok: false,
      error: {
        code: 'AGENT_API_DISABLED',
        message: 'Enable local network agents in Storyboard Tool settings before pairing an agent.'
      }
    });
  }

  if (!agentApi.desktopConfig) {
    return res.status(503).json({
      ok: false,
      error: {
        code: 'AGENT_PAIRING_UNAVAILABLE',
        message: 'Pairing requires the Electron desktop configuration.'
      }
    });
  }

  const pairing = agentApi.pairing;
  if (!pairing || !pairing.codeHash || !pairing.expiresAt || Date.parse(pairing.expiresAt) <= Date.now()) {
    return res.status(410).json({
      ok: false,
      error: {
        code: 'AGENT_PAIRING_EXPIRED',
        message: 'Start a new pairing session in Storyboard Tool settings.'
      }
    });
  }

  const code = normalizePairingCode(req.body?.code);
  if (!constantTimeEqual(pairing.codeHash, hashAgentSecret(code))) {
    return res.status(401).json({
      ok: false,
      error: {
        code: 'AGENT_PAIRING_CODE_INVALID',
        message: 'The pairing code is invalid.'
      }
    });
  }

  const token = crypto.randomBytes(32)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const now = new Date().toISOString();
  const requestedName = normalizeAgentLabel(req.body?.name, '');
  const requestedType = inferRequestedAgentType(
    requestedName,
    req.body?.type || req.body?.agentType || req.body?.kind
  );
  const agent = {
    id: crypto.randomUUID(),
    name: requestedName || requestedType || 'Paired Agent',
    type: requestedType,
    tokenHash: hashAgentSecret(token),
    createdAt: now,
    lastUsedAt: null,
    revokedAt: null
  };

  const desktopConfig = agentApi.desktopConfig;
  const nextAgentApi = {
    ...(desktopConfig.agentApi || {}),
    enabled: true,
    host: desktopConfig.agentApi?.host || '0.0.0.0',
    pairing: null,
    agents: [...agentApi.agents, agent]
  };

  writeAgentDesktopConfig({ ...desktopConfig, agentApi: nextAgentApi });

  const skill = await getAgentSkillMetadata(req);

  res.json({
    ok: true,
    data: {
      token,
      apiBaseUrl: `${req.protocol}://${req.get('host')}`,
      skill,
      agent: {
        id: agent.id,
        name: agent.name,
        type: agent.type,
        createdAt: agent.createdAt
      },
      nextSteps: [
        'Save the token locally as STORYBOARD_AGENT_TOKEN or equivalent agent configuration. Do not post the token back into chat.',
        'Tell the user that the pairing response includes a matching Storyboard Tool API skill bundle.',
        'Ask for confirmation before installing or replacing the local storyboard-tool-api skill.',
        'Download skill.archiveUrl with the paired token and install only after the computed SHA-256 matches skill.sha256.'
      ],
      activeProject
    }
  });
});

app.use('/api/agent', requireAgentApiToken);

app.get('/api/agent/skill/storyboard-tool-api.zip', async (req, res) => {
  try {
    const bundle = await buildAgentSkillBundle();
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${bundle.filename}"`);
    res.setHeader('X-Skill-SHA256', bundle.sha256);
    res.send(bundle.zip);
  } catch (err) {
    console.error('[Agent API] Failed to build skill bundle:', err);
    res.status(500).json({
      ok: false,
      error: {
        code: 'AGENT_SKILL_BUNDLE_FAILED',
        message: 'Failed to build the Storyboard Tool agent skill bundle.'
      }
    });
  }
});

app.get('/api/agent/health', async (req, res) => {
  const agentApi = getAgentApiConfig();
  res.json({
    ok: true,
    data: {
      app: 'Storyboard Tool',
      activeProject,
      projectsDir: PROJECTS_DIR,
      agentApiEnabled: agentApi.enabled,
      lanMode: AGENT_LAN_MODE,
      host: SERVER_HOST,
      agent: req.agentApi?.agent || null
    }
  });
});

app.get('/api/agent/project', async (req, res) => {
  try {
    const [storyboard, characters, locations, objects] = await Promise.all([
      readStoryboard(),
      readCharacters(),
      readLocations(),
      readObjects()
    ]);

    res.json({
      ok: true,
      data: {
        project: activeProject,
        projectDir: getProjectDir(),
        storyboard,
        entities: {
          characters,
          locations,
          objects
        }
      }
    });
  } catch (err) {
    console.error('[Agent API] Failed to read project:', err);
    res.status(500).json({
      ok: false,
      error: {
        code: 'AGENT_PROJECT_READ_FAILED',
        message: 'Failed to read active project data.'
      }
    });
  }
});

app.post('/api/agent/storyboard/cards/reorder', async (req, res) => {
  try {
    const { orderedIds, positions, metadata = {} } = req.body;
    const storyboard = await readStoryboard();
    const cardMap = new Map(storyboard.cards.map(card => [card.id, card]));

    if (positions !== undefined) {
      if (!Array.isArray(positions)) {
        return res.status(400).json({
          ok: false,
          error: {
            code: 'AGENT_INVALID_POSITIONS',
            message: 'positions must be an array of { id, gridPosition }.'
          }
        });
      }

      const seen = new Set();
      for (const item of positions) {
        if (!item || typeof item.id !== 'string' || !Number.isInteger(item.gridPosition) || item.gridPosition < 0) {
          return res.status(400).json({
            ok: false,
            error: {
              code: 'AGENT_INVALID_POSITION_ITEM',
              message: 'Each position item must include id and a non-negative integer gridPosition.'
            }
          });
        }
        if (!cardMap.has(item.id)) {
          return res.status(404).json({
            ok: false,
            error: {
              code: 'AGENT_CARD_NOT_FOUND',
              message: `Storyboard card not found: ${item.id}`
            }
          });
        }
        if (seen.has(item.id)) {
          return res.status(400).json({
            ok: false,
            error: {
              code: 'AGENT_DUPLICATE_CARD_ID',
              message: `Duplicate card id: ${item.id}`
            }
          });
        }
        seen.add(item.id);
      }

      for (const item of positions) {
        cardMap.get(item.id).gridPosition = item.gridPosition;
      }
    } else if (orderedIds !== undefined) {
      if (!Array.isArray(orderedIds) || !orderedIds.every(id => typeof id === 'string')) {
        return res.status(400).json({
          ok: false,
          error: {
            code: 'AGENT_INVALID_ORDERED_IDS',
            message: 'orderedIds must be an array of card id strings.'
          }
        });
      }

      const seen = new Set();
      orderedIds.forEach((id, index) => {
        if (!cardMap.has(id)) {
          throw Object.assign(new Error(`Storyboard card not found: ${id}`), { statusCode: 404, code: 'AGENT_CARD_NOT_FOUND' });
        }
        if (seen.has(id)) {
          throw Object.assign(new Error(`Duplicate card id: ${id}`), { statusCode: 400, code: 'AGENT_DUPLICATE_CARD_ID' });
        }
        seen.add(id);
        cardMap.get(id).gridPosition = index + 1;
      });
    } else {
      return res.status(400).json({
        ok: false,
        error: {
          code: 'AGENT_REORDER_BODY_REQUIRED',
          message: 'Provide positions or orderedIds.'
        }
      });
    }

    if (!metadata.dryRun) {
      await syncFoldersWithStoryboard(storyboard);
      await writeStoryboard(storyboard);
    }

    console.log(`[Agent API] Reordered storyboard cards for ${activeProject}${metadata.dryRun ? ' (dry run)' : ''}`);
    res.json({
      ok: true,
      data: {
        dryRun: Boolean(metadata.dryRun),
        cards: storyboard.cards
      }
    });
  } catch (err) {
    const statusCode = err.statusCode || 500;
    const code = err.code || 'AGENT_STORYBOARD_REORDER_FAILED';
    if (statusCode >= 500) {
      console.error('[Agent API] Failed to reorder storyboard cards:', err);
    }
    res.status(statusCode).json({
      ok: false,
      error: {
        code,
        message: err.message || 'Failed to reorder storyboard cards.'
      }
    });
  }
});

// Protect all /api/* routes except public endpoints; paired agents can use the
// same validated app API by sending their token as Bearer or X-Agent-Api-Token.
app.use('/api', protectApiRoutesOrAgentToken);

// ============ SHARE MANAGEMENT ENDPOINTS ============

// GET /api/shares - List all share links for current project
app.get('/api/shares', async (req, res) => {
  try {
    const data = await readShares();
    res.json(data.shares || []);
  } catch (err) {
    console.error('Error reading shares:', err);
    res.status(500).json({ error: 'Failed to load shares' });
  }
});

// POST /api/shares - Create a new share link
app.post('/api/shares', async (req, res) => {
  try {
    const { name, expiresInDays } = req.body;

    const token = generateShareToken();
    const shareName = typeof name === 'string' && name.trim()
      ? name.trim()
      : `Share ${new Date().toLocaleDateString()}`;
    const share = {
      token,
      name: shareName,
      createdAt: new Date().toISOString(),
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString() : null
    };

    const data = await readShares();
    data.shares = data.shares || [];
    data.shares.push(share);
    await writeShares(data);

    console.log(`  Created share link: ${share.name} (${token})`);
    res.json({
      ...share,
      url: `/share/${token}`
    });
  } catch (err) {
    console.error('Error creating share:', err);
    res.status(500).json({ error: 'Failed to create share link' });
  }
});

// DELETE /api/shares/:token - Revoke a share link
app.delete('/api/shares/:token', async (req, res) => {
  try {
    const { token } = req.params;
    const data = await readShares();
    
    const index = data.shares.findIndex(s => s.token === token);
    if (index === -1) {
      return res.status(404).json({ error: 'Share link not found' });
    }

    const removed = data.shares.splice(index, 1)[0];
    await writeShares(data);

    console.log(`  Revoked share link: ${removed.name} (${token})`);
    res.json({ success: true });
  } catch (err) {
    console.error('Error revoking share:', err);
    res.status(500).json({ error: 'Failed to revoke share link' });
  }
});

// Serve shots from shared projects (for thumbnails/images in read-only view)
app.use('/share/:token/shots', async (req, res, next) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).send('Not found');
  }

  const shotsDir = path.join(PROJECTS_DIR, result.project, 'shots');
  express.static(shotsDir)(req, res, next);
});

// Serve assets from shared projects
app.use('/share/:token/assets', async (req, res, next) => {
  const { token } = req.params;
  const result = await findProjectByToken(token);

  if (!result) {
    return res.status(404).send('Not found');
  }

  const assetsDir = path.join(PROJECTS_DIR, result.project, 'assets');
  express.static(assetsDir)(req, res, next);
});

app.use(express.static(path.join(__dirname, 'public')));

// Dynamic shots static serving (re-evaluated per request)
app.use('/shots', (req, res, next) => {
  express.static(getShotsDir())(req, res, next);
});

// Dynamic assets static serving (re-evaluated per request)
app.use('/assets', (req, res, next) => {
  express.static(getAssetsDir())(req, res, next);
});

// Dynamic characters static serving
app.use('/characters', (req, res, next) => {
  express.static(getCharactersDir())(req, res, next);
});

// Dynamic locations static serving
app.use('/locations', (req, res, next) => {
  express.static(getLocationsDir())(req, res, next);
});

// Dynamic objects static serving
app.use('/objects', (req, res, next) => {
  express.static(getObjectsDir())(req, res, next);
});

// Multer storage configuration for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Will be set dynamically per request
    cb(null, req.uploadDir);
  },
  filename: (req, file, cb) => {
    if (req.uploadMode === 'asset-pool') {
      const ext = path.extname(file.originalname);
      cb(null, `${crypto.randomBytes(8).toString('hex')}${ext}`);
      return;
    }

    // Keep original filename
    cb(null, file.originalname);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();

    if (req.uploadType === 'images' && IMAGE_EXTENSIONS.includes(ext)) {
      cb(null, true);
    } else if (req.uploadType === 'videos' && VIDEO_EXTENSIONS.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type: ${ext}`), false);
    }
  }
});

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov'];
const VIDEO_THUMBNAIL_SAMPLE_WIDTH = 160;
const VIDEO_THUMBNAIL_SAMPLE_HEIGHT = 90;
const VIDEO_THUMBNAIL_SAMPLE_COUNT = 16;
const VIDEO_THUMBNAIL_SKIP_RATIO = 0.08;
const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE_BIN = process.env.FFPROBE_PATH || 'ffprobe';

// Default storyboard data
const DEFAULT_STORYBOARD = {
  version: 1,
  gridConfig: {
    columns: 10,
    layout: 'fixed',
    totalSlots: 50
  },
  cards: []
};

function isBenchCard(card) {
  return card?.placement === 'bench' || card?.isBenched === true;
}

function getMainStoryboardCards(cards = []) {
  return cards.filter(card => card && !isBenchCard(card));
}

function normalizeBenchCards(cards = []) {
  const benchCards = cards
    .filter(isBenchCard)
    .sort((a, b) => {
      const aPos = Number.isInteger(a.benchPosition) && a.benchPosition > 0 ? a.benchPosition : Number.MAX_SAFE_INTEGER;
      const bPos = Number.isInteger(b.benchPosition) && b.benchPosition > 0 ? b.benchPosition : Number.MAX_SAFE_INTEGER;
      return aPos - bPos;
    });

  benchCards.forEach((card, index) => {
    card.placement = 'bench';
    delete card.isBenched;
    card.gridPosition = 0;
    card.benchPosition = index + 1;
  });
}

function ensureStoryboardSlotCoverage(data) {
  if (!data || typeof data !== 'object') {
    return DEFAULT_STORYBOARD;
  }

  data.gridConfig = {
    ...DEFAULT_STORYBOARD.gridConfig,
    ...(data.gridConfig || {})
  };

  if (!Array.isArray(data.cards)) {
    data.cards = [];
  }

  normalizeBenchCards(data.cards);

  const configuredSlots = Number.isInteger(data.gridConfig.totalSlots)
    ? data.gridConfig.totalSlots
    : DEFAULT_STORYBOARD.gridConfig.totalSlots;

  const maxCardPosition = getMainStoryboardCards(data.cards).reduce((max, card) => {
    return Number.isInteger(card.gridPosition) && card.gridPosition > 0 && card.gridPosition > max
      ? card.gridPosition
      : max;
  }, 0);

  data.gridConfig.totalSlots = Math.max(0, configuredSlots, maxCardPosition);
  return data;
}

function stripComputedStoryboardFields(data) {
  if (!data || typeof data !== 'object') {
    return data;
  }

  return {
    ...data,
    gridConfig: { ...(data.gridConfig || {}) },
    cards: Array.isArray(data.cards)
      ? data.cards.map(card => {
        if (!card || typeof card !== 'object') return card;
        const { hasVideos, videoCount, ...persistedCard } = card;
        return persistedCard;
      })
      : []
  };
}

// Default characters data
const DEFAULT_CHARACTERS = {
  version: 1,
  items: []
};

// Default locations data
const DEFAULT_LOCATIONS = {
  version: 1,
  items: []
};

// Default objects data
const DEFAULT_OBJECTS = {
  version: 1,
  items: []
};

// Initialize project directory and storyboard file
async function initializeData() {
  try {
    // Ensure projects directory exists
    await fs.mkdir(PROJECTS_DIR, { recursive: true });

    // Cleanup any orphaned sync folders from previous crashes
    await cleanupOrphanedSyncFolders();

    // Ensure active project directory and shots folder exist
    await fs.mkdir(getShotsDir(), { recursive: true });
    await fs.mkdir(path.join(getAssetsDir(), 'images'), { recursive: true });
    await fs.mkdir(path.join(getAssetsDir(), 'videos'), { recursive: true });
    
    // Ensure characters, locations, and objects directories exist
    await fs.mkdir(getCharactersDir(), { recursive: true });
    await fs.mkdir(getLocationsDir(), { recursive: true });
    await fs.mkdir(getObjectsDir(), { recursive: true });

    // Initialize storyboard data file
    try {
      await fs.access(getStoryboardFile());
    } catch {
      await fs.writeFile(getStoryboardFile(), JSON.stringify(DEFAULT_STORYBOARD, null, 2));
      console.log(`Created default storyboard-data.json for project: ${activeProject}`);
    }
    
    // Initialize characters data file
    try {
      await fs.access(getCharactersDataFile());
    } catch {
      await fs.writeFile(getCharactersDataFile(), JSON.stringify(DEFAULT_CHARACTERS, null, 2));
      console.log(`Created default characters-data.json for project: ${activeProject}`);
    }
    
    // Initialize locations data file
    try {
      await fs.access(getLocationsDataFile());
    } catch {
      await fs.writeFile(getLocationsDataFile(), JSON.stringify(DEFAULT_LOCATIONS, null, 2));
      console.log(`Created default locations-data.json for project: ${activeProject}`);
    }
    
    // Initialize objects data file
    try {
      await fs.access(getObjectsDataFile());
    } catch {
      await fs.writeFile(getObjectsDataFile(), JSON.stringify(DEFAULT_OBJECTS, null, 2));
      console.log(`Created default objects-data.json for project: ${activeProject}`);
    }
    
    // Run version migration for existing shots
    await migrateAllShotsToVersioned();
  } catch (err) {
    console.error('Error initializing data:', err);
  }
}

/**
 * Clean up orphaned _sync_temp_ folders across all projects
 */
async function cleanupOrphanedSyncFolders() {
  try {
    const projects = await fs.readdir(PROJECTS_DIR, { withFileTypes: true });
    for (const project of projects) {
      if (project.isDirectory()) {
        const shotsDir = path.join(PROJECTS_DIR, project.name, 'shots');
        try {
          const contents = await fs.readdir(shotsDir, { withFileTypes: true });
          for (const item of contents) {
            if (item.isDirectory() && item.name.startsWith('_sync_temp_')) {
              console.log(`  [Cleanup] Removing orphaned temp folder: ${item.name}`);
              await fs.rm(path.join(shotsDir, item.name), { recursive: true, force: true });
            }
          }
        } catch (err) {
          // Shots dir might not exist yet
        }
      }
    }
  } catch (err) {
    console.warn('[Sync] Failed to cleanup orphaned folders:', err.message);
  }
}

// Helper: Read storyboard data
async function readStoryboard() {
  const data = await fs.readFile(getStoryboardFile(), 'utf-8');
  return ensureStoryboardSlotCoverage(JSON.parse(data));
}

// Helper: Write storyboard data (with lock to prevent concurrent write corruption)
async function writeStoryboard(data) {
  const filepath = getStoryboardFile();
  const release = await fileLock.acquire(filepath);
  try {
    ensureStoryboardSlotCoverage(data);
    await fs.writeFile(filepath, JSON.stringify(stripComputedStoryboardFields(data), null, 2));
  } finally {
    fileLock.release(filepath, release);
  }
}

// Helper: Read characters data
async function readCharacters() {
  try {
    const data = await fs.readFile(getCharactersDataFile(), 'utf-8');
    return JSON.parse(data);
  } catch {
    return DEFAULT_CHARACTERS;
  }
}

// Helper: Write characters data (with lock to prevent concurrent write corruption)
async function writeCharacters(data) {
  const filepath = getCharactersDataFile();
  const release = await fileLock.acquire(filepath);
  try {
    await fs.writeFile(filepath, JSON.stringify(data, null, 2));
  } finally {
    fileLock.release(filepath, release);
  }
}

// Helper: Read locations data
async function readLocations() {
  try {
    const data = await fs.readFile(getLocationsDataFile(), 'utf-8');
    return JSON.parse(data);
  } catch {
    return DEFAULT_LOCATIONS;
  }
}

// Helper: Write locations data (with lock to prevent concurrent write corruption)
async function writeLocations(data) {
  const filepath = getLocationsDataFile();
  const release = await fileLock.acquire(filepath);
  try {
    await fs.writeFile(filepath, JSON.stringify(data, null, 2));
  } finally {
    fileLock.release(filepath, release);
  }
}

// Helper: Read objects data
async function readObjects() {
  try {
    const data = await fs.readFile(getObjectsDataFile(), 'utf-8');
    return JSON.parse(data);
  } catch {
    return DEFAULT_OBJECTS;
  }
}

// Helper: Write objects data (with lock to prevent concurrent write corruption)
async function writeObjects(data) {
  const filepath = getObjectsDataFile();
  const release = await fileLock.acquire(filepath);
  try {
    await fs.writeFile(filepath, JSON.stringify(data, null, 2));
  } finally {
    fileLock.release(filepath, release);
  }
}

// Helper: Build entity folder name (for characters/locations/objects - no position prefix)
// Format: Alucard_a3f8b2c1
function buildEntityFolderName(name, id) {
  const nameSlug = slugifyForFolder(name);
  return `${nameSlug}_${id}`;
}

// Helper: Generate 8-character unique ID
function generateShortId() {
  return crypto.randomBytes(4).toString('hex'); // 8 hex characters
}

// Helper: Slugify title for folder names (underscores instead of dashes for readability)
function slugifyForFolder(text) {
  return text
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// Helper: Build folder name from position, title, and ID
// Format: 001_Mirror_Reflection_a3f8b2c1
function buildFolderName(position, title, id) {
  const posStr = String(position).padStart(3, '0');
  const titleSlug = slugifyForFolder(title);
  return `${posStr}_${titleSlug}_${id}`;
}

// Helper: Extract ID from folder name (last 8 characters)
function extractIdFromFolder(folderName) {
  return folderName.slice(-8);
}

// Helper: Get files in directory with extensions filter
async function getFilesInDir(dir, extensions) {
  try {
    const files = await fs.readdir(dir);
    return files.filter(f => {
      const ext = path.extname(f).toLowerCase();
      return extensions.includes(ext);
    });
  } catch {
    return [];
  }
}

// Helper: Get files in directory, ordered by order.json if it exists
async function getOrderedFilesInDir(dir, extensions) {
  const files = await getFilesInDir(dir, extensions);
  if (files.length === 0) return [];

  try {
    const orderPath = path.join(dir, 'order.json');
    const orderData = JSON.parse(await fs.readFile(orderPath, 'utf-8'));

    // Sort files according to order.json, putting unknown files at the end
    const orderedFiles = [];
    for (const filename of orderData) {
      if (files.includes(filename)) {
        orderedFiles.push(filename);
      }
    }
    // Add any files not in order.json
    for (const file of files) {
      if (!orderedFiles.includes(file)) {
        orderedFiles.push(file);
      }
    }
    return orderedFiles;
  } catch {
    // No order.json, return files in filesystem order
    return files;
  }
}

// Helper: Save file order to order.json
async function saveFileOrder(dir, filenames) {
  // Ensure directory exists before writing
  await fs.mkdir(dir, { recursive: true });
  const orderPath = path.join(dir, 'order.json');
  await fs.writeFile(orderPath, JSON.stringify(filenames, null, 2));
}

// ============ ASSET POOL HELPERS ============

function getMediaJsonPath(versionDir) {
  return path.join(versionDir, 'media.json');
}

function mediaTypeToAssetType(mediaType) {
  return mediaType === 'images' ? 'image' : 'video';
}

function createAssetId(mediaType) {
  const prefix = mediaType === 'images' ? 'img' : 'vid';
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function slugifyForAssetName(text) {
  const slug = slugifyForFolder(text || 'Untitled');
  return slug || 'Untitled';
}

function isAssetRef(ref) {
  return ref && typeof ref === 'object' && ref.kind === 'asset' && typeof ref.assetId === 'string';
}

function isLegacyRef(ref) {
  return ref && typeof ref === 'object' && ref.kind === 'legacy' && typeof ref.filename === 'string';
}

async function readVersionMediaManifest(versionDir) {
  try {
    const manifest = JSON.parse(await fs.readFile(getMediaJsonPath(versionDir), 'utf-8'));
    return {
      images: Array.isArray(manifest.images) ? manifest.images : [],
      videos: Array.isArray(manifest.videos) ? manifest.videos : []
    };
  } catch {
    return { images: [], videos: [] };
  }
}

async function writeVersionMediaManifest(versionDir, manifest) {
  await fs.mkdir(versionDir, { recursive: true });
  await fs.writeFile(getMediaJsonPath(versionDir), JSON.stringify({
    images: Array.isArray(manifest.images) ? manifest.images : [],
    videos: Array.isArray(manifest.videos) ? manifest.videos : []
  }, null, 2));
}

function getAssetDir(mediaType, assetId, projectDir = getProjectDir()) {
  return path.join(getAssetsDir(projectDir), mediaType, assetId);
}

async function findAssetFile(assetDir, asset) {
  if (asset && asset.filename) {
    return asset.filename;
  }

  const files = await fs.readdir(assetDir);
  return files.find(file => file !== 'asset.json' && file !== 'prompt.md') || null;
}

async function readAsset(mediaType, assetId, projectDir = getProjectDir()) {
  const assetDir = getAssetDir(mediaType, assetId, projectDir);
  try {
    const asset = JSON.parse(await fs.readFile(path.join(assetDir, 'asset.json'), 'utf-8'));
    const filename = await findAssetFile(assetDir, asset);

    if (!filename) return null;

    return {
      ...asset,
      id: asset.id || assetId,
      filename,
      path: `assets/${mediaType}/${assetId}/${filename}`
    };
  } catch {
    return null;
  }
}

async function getVersionMediaRefs(versionDir, mediaType, legacyFiles) {
  const manifest = await readVersionMediaManifest(versionDir);
  const refs = Array.isArray(manifest[mediaType]) ? manifest[mediaType] : [];
  const normalizedRefs = refs
    .map(ref => {
      if (typeof ref === 'string') {
        return ref.startsWith('img_') || ref.startsWith('vid_')
          ? { kind: 'asset', assetId: ref }
          : { kind: 'legacy', filename: ref };
      }
      return ref;
    })
    .filter(ref => isAssetRef(ref) || isLegacyRef(ref));

  const referencedLegacy = new Set(
    normalizedRefs.filter(isLegacyRef).map(ref => ref.filename)
  );
  for (const ref of normalizedRefs) {
    if (isAssetRef(ref) && ref.legacyFilename) {
      referencedLegacy.add(ref.legacyFilename);
    }
  }

  for (const filename of legacyFiles) {
    if (!referencedLegacy.has(filename)) {
      normalizedRefs.push({ kind: 'legacy', filename });
    }
  }

  return normalizedRefs;
}

async function resolveVersionMediaPaths(versionDir, version, shotFolderName, mediaType, extensions, projectDir = getProjectDir()) {
  const legacyDir = path.join(versionDir, mediaType);
  const legacyFiles = await getOrderedFilesInDir(legacyDir, extensions);
  const refs = await getVersionMediaRefs(versionDir, mediaType, legacyFiles);
  const paths = [];

  for (const ref of refs) {
    if (isLegacyRef(ref)) {
      if (legacyFiles.includes(ref.filename)) {
        paths.push(`shots/${shotFolderName}/${version}/${mediaType}/${ref.filename}`);
      }
      continue;
    }

    if (isAssetRef(ref)) {
      const asset = await readAsset(mediaType, ref.assetId, projectDir);
      if (asset) {
        paths.push(asset.path);
      }
    }
  }

  return paths;
}

async function getNextAssetIteration(shotId, version, mediaType) {
  const assetRoot = path.join(getAssetsDir(), mediaType);
  let maxIteration = 0;

  try {
    const entries = await fs.readdir(assetRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      try {
        const asset = JSON.parse(await fs.readFile(path.join(assetRoot, entry.name, 'asset.json'), 'utf-8'));
        if (asset.shotIdAtImport === shotId && asset.versionAtImport === version) {
          const iteration = Number(asset.iteration);
          if (Number.isInteger(iteration) && iteration > maxIteration) {
            maxIteration = iteration;
          }
        }
      } catch { }
    }
  } catch { }

  return maxIteration + 1;
}

async function createAssetFromUploadedFile(card, version, mediaType, uploadedFile, iteration) {
  const assetType = mediaTypeToAssetType(mediaType);
  const assetId = createAssetId(mediaType);
  const ext = path.extname(uploadedFile.originalname).toLowerCase();
  const shotSlug = slugifyForAssetName(card.title);
  const iterationSlug = `i${String(iteration).padStart(2, '0')}`;
  const filename = `${shotSlug}_${version}_${iterationSlug}_${assetId}${ext}`;
  const assetDir = getAssetDir(mediaType, assetId);
  const destinationPath = path.join(assetDir, filename);
  const createdAt = new Date().toISOString();

  await fs.mkdir(assetDir, { recursive: true });
  await fs.rename(uploadedFile.path, destinationPath);

  const asset = {
    id: assetId,
    type: assetType,
    filename,
    originalFilename: uploadedFile.originalname,
    shotIdAtImport: card.id,
    shotTitleAtImport: card.title,
    versionAtImport: version,
    iteration,
    createdAt,
    size: uploadedFile.size
  };

  await fs.writeFile(path.join(assetDir, 'asset.json'), JSON.stringify(asset, null, 2));
  await fs.writeFile(path.join(assetDir, 'prompt.md'), '');

  return {
    ...asset,
    path: `assets/${mediaType}/${assetId}/${filename}`
  };
}

async function createAssetFromLegacyFile(card, version, mediaType, sourcePath, originalFilename, iteration, legacyOriginalPath) {
  const assetType = mediaTypeToAssetType(mediaType);
  const assetId = createAssetId(mediaType);
  const ext = path.extname(originalFilename).toLowerCase();
  const shotSlug = slugifyForAssetName(card.title);
  const iterationSlug = `i${String(iteration).padStart(2, '0')}`;
  const filename = `${shotSlug}_${version}_${iterationSlug}_${assetId}${ext}`;
  const assetDir = getAssetDir(mediaType, assetId);
  const destinationPath = path.join(assetDir, filename);
  const createdAt = new Date().toISOString();
  const stat = await fs.stat(sourcePath);

  await fs.mkdir(assetDir, { recursive: true });
  await fs.copyFile(sourcePath, destinationPath);

  const asset = {
    id: assetId,
    type: assetType,
    filename,
    originalFilename,
    shotIdAtImport: card.id,
    shotTitleAtImport: card.title,
    versionAtImport: version,
    iteration,
    createdAt,
    size: stat.size,
    migratedFromLegacy: true,
    legacyOriginalPath
  };

  await fs.writeFile(path.join(assetDir, 'asset.json'), JSON.stringify(asset, null, 2));
  await fs.writeFile(path.join(assetDir, 'prompt.md'), '');

  return {
    ...asset,
    path: `assets/${mediaType}/${assetId}/${filename}`
  };
}

async function findAssetByLegacyOriginalPath(mediaType, legacyOriginalPath) {
  const assetRoot = path.join(getAssetsDir(), mediaType);

  try {
    const entries = await fs.readdir(assetRoot, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;

      try {
        const asset = JSON.parse(await fs.readFile(path.join(assetRoot, entry.name, 'asset.json'), 'utf-8'));
        if (asset.legacyOriginalPath === legacyOriginalPath) {
          return { ...asset, id: asset.id || entry.name };
        }
      } catch { }
    }
  } catch { }

  return null;
}

async function copyFileIfExists(sourcePath, destinationPath) {
  try {
    await fs.access(sourcePath);
    await fs.mkdir(path.dirname(destinationPath), { recursive: true });
    await fs.copyFile(sourcePath, destinationPath);
    return true;
  } catch {
    return false;
  }
}

async function createPreMigrationBackup(storyboard) {
  const timestamp = new Date().toISOString()
    .replace(/[:.]/g, '-')
    .replace('T', '_')
    .replace('Z', '');
  const backupDir = path.join(getBackupsDir(), `pre_asset_migration_${timestamp}`);
  const copiedFiles = [];
  const rootFiles = [
    'storyboard-data.json',
    'characters-data.json',
    'locations-data.json',
    'objects-data.json',
    'shares.json'
  ];

  for (const file of rootFiles) {
    const copied = await copyFileIfExists(
      path.join(getProjectDir(), file),
      path.join(backupDir, file)
    );
    if (copied) copiedFiles.push(file);
  }

  const versionControlFiles = ['media.json', 'image_prompt.md', 'video_prompt.md'];
  const mediaControlFiles = ['order.json'];

  for (const card of storyboard.cards || []) {
    if (!card?.id) continue;

    const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : card.id);
    const shotDir = getFolderPath(card);
    const versions = await getVersionFolders(shotDir);

    for (const file of ['notes.md', 'prompts.md']) {
      const relativePath = path.join('shots', folderName, file);
      const copied = await copyFileIfExists(
        path.join(shotDir, file),
        path.join(backupDir, relativePath)
      );
      if (copied) copiedFiles.push(relativePath.replace(/\\/g, '/'));
    }

    for (const version of versions) {
      const versionDir = path.join(shotDir, version);
      for (const file of versionControlFiles) {
        const relativePath = path.join('shots', folderName, version, file);
        const copied = await copyFileIfExists(
          path.join(versionDir, file),
          path.join(backupDir, relativePath)
        );
        if (copied) copiedFiles.push(relativePath.replace(/\\/g, '/'));
      }

      for (const mediaDirName of ['images', 'videos']) {
        for (const file of mediaControlFiles) {
          const relativePath = path.join('shots', folderName, version, mediaDirName, file);
          const copied = await copyFileIfExists(
            path.join(versionDir, mediaDirName, file),
            path.join(backupDir, relativePath)
          );
          if (copied) copiedFiles.push(relativePath.replace(/\\/g, '/'));
        }
      }
    }
  }

  const metadata = {
    createdAt: new Date().toISOString(),
    type: 'pre_asset_migration',
    project: activeProject,
    copiedFiles
  };

  await fs.mkdir(backupDir, { recursive: true });
  await fs.writeFile(path.join(backupDir, 'backup.json'), JSON.stringify(metadata, null, 2));

  return {
    path: backupDir,
    relativePath: path.relative(getProjectDir(), backupDir).replace(/\\/g, '/'),
    copiedFiles: copiedFiles.length
  };
}

async function linkAssetsToVersion(versionDir, mediaType, assets) {
  const manifest = await readVersionMediaManifest(versionDir);
  const legacyFiles = await getOrderedFilesInDir(
    path.join(versionDir, mediaType),
    mediaType === 'images' ? IMAGE_EXTENSIONS : VIDEO_EXTENSIONS
  );
  const refs = await getVersionMediaRefs(versionDir, mediaType, legacyFiles);

  for (const asset of assets) {
    refs.push({ kind: 'asset', assetId: asset.id });
  }

  manifest[mediaType] = refs;
  await writeVersionMediaManifest(versionDir, manifest);
}

async function linkAssetRefsToVersion(versionDir, mediaType, assetRefs) {
  const manifest = await readVersionMediaManifest(versionDir);
  let refs = (Array.isArray(manifest[mediaType]) ? manifest[mediaType] : [])
    .map(ref => {
      if (typeof ref === 'string') {
        return ref.startsWith('img_') || ref.startsWith('vid_')
          ? { kind: 'asset', assetId: ref }
          : { kind: 'legacy', filename: ref };
      }
      return ref;
    })
    .filter(ref => isAssetRef(ref) || isLegacyRef(ref));

  for (const assetRef of assetRefs) {
    if (assetRef.legacyFilename) {
      refs = refs.filter(ref => !(isLegacyRef(ref) && ref.filename === assetRef.legacyFilename));
    }

    const alreadyLinked = refs.some(ref => isAssetRef(ref) && ref.assetId === assetRef.assetId);
    if (!alreadyLinked) {
      refs.push(assetRef);
    }
  }

  manifest[mediaType] = refs;
  await writeVersionMediaManifest(versionDir, manifest);
}

async function unlinkMediaFromVersion(versionDir, mediaType, filenameOrAssetId) {
  const manifest = await readVersionMediaManifest(versionDir);
  const refs = Array.isArray(manifest[mediaType]) ? manifest[mediaType] : [];

  manifest[mediaType] = refs.filter(ref => {
    const normalized = typeof ref === 'string'
      ? (ref.startsWith('img_') || ref.startsWith('vid_') ? { kind: 'asset', assetId: ref } : { kind: 'legacy', filename: ref })
      : ref;

    if (isAssetRef(normalized)) return normalized.assetId !== filenameOrAssetId;
    if (isLegacyRef(normalized)) return normalized.filename !== filenameOrAssetId;
    return false;
  });

  await writeVersionMediaManifest(versionDir, manifest);
}

// ============ VERSION HELPERS ============

const MARKDOWN_EXTENSIONS = ['.md'];

/**
 * Check if a shot folder uses the old flat structure (no version subfolders)
 */
async function isLegacyShotFolder(shotDir) {
  try {
    // Check if images/ or videos/ exist directly in shotDir (old structure)
    const imagesDir = path.join(shotDir, 'images');
    const videosDir = path.join(shotDir, 'videos');
    
    let hasLegacyImages = false;
    let hasLegacyVideos = false;
    
    try {
      const stat = await fs.stat(imagesDir);
      hasLegacyImages = stat.isDirectory();
    } catch { }
    
    try {
      const stat = await fs.stat(videosDir);
      hasLegacyVideos = stat.isDirectory();
    } catch { }
    
    // Also check there's no v01 folder yet
    try {
      await fs.access(path.join(shotDir, 'v01'));
      return false; // Already migrated
    } catch { }
    
    return hasLegacyImages || hasLegacyVideos;
  } catch {
    return false;
  }
}

/**
 * Get list of version folders in a shot directory
 * Returns array like ['v01', 'v02', 'v03'] sorted ascending
 */
async function getVersionFolders(shotDir) {
  try {
    const entries = await fs.readdir(shotDir, { withFileTypes: true });
    const versions = entries
      .filter(e => e.isDirectory() && /^v\d{2}$/.test(e.name))
      .map(e => e.name)
      .sort();
    return versions;
  } catch {
    return [];
  }
}

/**
 * Get the next version number for a shot (e.g., 'v04' if v01, v02, v03 exist)
 */
async function getNextVersionNumber(shotDir) {
  const versions = await getVersionFolders(shotDir);
  if (versions.length === 0) return 'v01';
  
  const lastVersion = versions[versions.length - 1];
  const num = parseInt(lastVersion.slice(1), 10);
  return `v${String(num + 1).padStart(2, '0')}`;
}

/**
 * Get version data (images, videos, prompts) for a specific version
 */
async function getVersionData(shotDir, version, shotFolderName, projectDir = getProjectDir()) {
  const versionDir = path.join(shotDir, version);

  // Resolve both legacy files in the version folder and new asset-pool links.
  const images = await resolveVersionMediaPaths(versionDir, version, shotFolderName, 'images', IMAGE_EXTENSIONS, projectDir);
  const videos = await resolveVersionMediaPaths(versionDir, version, shotFolderName, 'videos', VIDEO_EXTENSIONS, projectDir);
  
  // Check for prompt files
  let imagePrompt = null;
  let videoPrompt = null;
  
  try {
    imagePrompt = await fs.readFile(path.join(versionDir, 'image_prompt.md'), 'utf-8');
  } catch { }
  
  try {
    videoPrompt = await fs.readFile(path.join(versionDir, 'video_prompt.md'), 'utf-8');
  } catch { }
  
  return {
    version,
    images,
    videos,
    hasImagePrompt: !!imagePrompt,
    hasVideoPrompt: !!videoPrompt,
    imagePrompt,
    videoPrompt
  };
}

async function getShotVideoCount(card, projectDir = getProjectDir()) {
  const folderName = getShotFolderName(card);
  if (!folderName) return 0;

  const shotDir = path.join(projectDir, 'shots', folderName);
  const versions = await getVersionFolders(shotDir);
  let videoCount = 0;

  for (const version of versions) {
    const versionDir = path.join(shotDir, version);
    const videos = await resolveVersionMediaPaths(
      versionDir,
      version,
      folderName,
      'videos',
      VIDEO_EXTENSIONS,
      projectDir
    );
    videoCount += videos.length;
  }

  return videoCount;
}

async function addVideoPresenceToStoryboard(data, projectDir = getProjectDir()) {
  const storyboard = ensureStoryboardSlotCoverage(data);

  return {
    ...storyboard,
    gridConfig: { ...storyboard.gridConfig },
    cards: await Promise.all((storyboard.cards || []).map(async card => {
      const videoCount = await getShotVideoCount(card, projectDir);
      return {
        ...card,
        hasVideos: videoCount > 0,
        videoCount
      };
    }))
  };
}

/**
 * Migrate a legacy shot folder to the versioned structure
 * Moves images/, videos/ into v01/, keeps notes.md at root
 */
async function migrateShotToVersioned(shotDir, shotTitle) {
  console.log(`  [Migration] Migrating shot: ${shotTitle}`);
  
  const v01Dir = path.join(shotDir, 'v01');
  await fs.mkdir(v01Dir, { recursive: true });
  await fs.mkdir(path.join(v01Dir, 'images'), { recursive: true });
  await fs.mkdir(path.join(v01Dir, 'videos'), { recursive: true });
  
  // Move images
  const oldImagesDir = path.join(shotDir, 'images');
  try {
    const images = await fs.readdir(oldImagesDir);
    for (const img of images) {
      await fs.rename(
        path.join(oldImagesDir, img),
        path.join(v01Dir, 'images', img)
      );
    }
    await fs.rmdir(oldImagesDir);
    console.log(`    Moved ${images.length} images to v01/`);
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`    Warning moving images: ${err.message}`);
  }
  
  // Move videos
  const oldVideosDir = path.join(shotDir, 'videos');
  try {
    const videos = await fs.readdir(oldVideosDir);
    for (const vid of videos) {
      await fs.rename(
        path.join(oldVideosDir, vid),
        path.join(v01Dir, 'videos', vid)
      );
    }
    await fs.rmdir(oldVideosDir);
    console.log(`    Moved ${videos.length} videos to v01/`);
  } catch (err) {
    if (err.code !== 'ENOENT') console.warn(`    Warning moving videos: ${err.message}`);
  }
  
  // Keep prompts.md at root as notes.md (or rename if already notes.md exists)
  // prompts.md in old system was general notes, not versioned prompts
  const oldPromptsPath = path.join(shotDir, 'prompts.md');
  const notesPath = path.join(shotDir, 'notes.md');
  
  try {
    await fs.access(oldPromptsPath);
    // If notes.md doesn't exist, rename prompts.md to notes.md
    try {
      await fs.access(notesPath);
      // notes.md exists, keep prompts.md as-is (user can clean up)
    } catch {
      // notes.md doesn't exist, rename prompts.md
      await fs.rename(oldPromptsPath, notesPath);
      console.log(`    Renamed prompts.md to notes.md`);
    }
  } catch { }
  
  console.log(`  [Migration] Completed: ${shotTitle}`);
}

/**
 * Run migration for all shots in the active project
 */
async function migrateAllShotsToVersioned() {
  console.log('[Migration] Checking for shots needing migration...');
  
  const shotsDir = getShotsDir();
  let migratedCount = 0;
  
  try {
    const entries = await fs.readdir(shotsDir, { withFileTypes: true });
    const shotFolders = entries.filter(e => e.isDirectory() && !e.name.startsWith('_'));
    
    for (const folder of shotFolders) {
      const shotDir = path.join(shotsDir, folder.name);
      
      if (await isLegacyShotFolder(shotDir)) {
        await migrateShotToVersioned(shotDir, folder.name);
        migratedCount++;
      }
    }
    
    if (migratedCount > 0) {
      console.log(`[Migration] Migrated ${migratedCount} shots to versioned structure.`);
      
      // Update thumbnail paths in storyboard data
      console.log('[Migration] Updating thumbnail paths in storyboard data...');
      const storyboard = await readStoryboard();
      let pathsUpdated = 0;
      
      for (const card of storyboard.cards) {
        if (card.thumbnailPath) {
          // Transform: shots/folder/images/file.png -> shots/folder/v01/images/file.png
          // Also supports video thumbnails: shots/folder/videos/file.mp4 -> shots/folder/v01/videos/file.mp4
          const match = card.thumbnailPath.match(/^(shots\/[^/]+)\/((?:images|videos)\/[^/]+)$/);
          if (match) {
            card.thumbnailPath = `${match[1]}/v01/${match[2]}`;
            pathsUpdated++;
          }
        }
      }
      
      if (pathsUpdated > 0) {
        await writeStoryboard(storyboard);
        console.log(`[Migration] Updated ${pathsUpdated} thumbnail paths.`);
      }
    } else {
      console.log('[Migration] All shots already use versioned structure.');
    }
  } catch (err) {
    console.error('[Migration] Error during migration:', err);
  }
}

/**
 * Create a timestamped prompt block
 */
function createPromptBlock(content) {
  const timestamp = new Date().toISOString();
  const blockId = crypto.randomBytes(4).toString('hex');
  return `<!-- block:${blockId} -->\n## ${timestamp}\n\n${content.trim()}\n\n<!-- /block:${blockId} -->\n`;
}

/**
 * Parse prompt file into blocks
 */
function parsePromptBlocks(fileContent) {
  const blockRegex = /<!-- block:([a-f0-9]+) -->\n## ([^\n]+)\n\n([\s\S]*?)\n\n<!-- \/block:\1 -->/g;
  const blocks = [];
  let match;
  while ((match = blockRegex.exec(fileContent)) !== null) {
    blocks.push({
      id: match[1],
      timestamp: match[2],
      content: match[3].trim()
    });
  }
  return blocks;
}

/**
 * Remove a block by ID from prompt content
 */
function removePromptBlock(fileContent, blockId) {
  const blockRegex = new RegExp(`<!-- block:${blockId} -->\\n## [^\\n]+\\n\\n[\\s\\S]*?\\n\\n<!-- \\/block:${blockId} -->\\n?`, 'g');
  return fileContent.replace(blockRegex, '').trim();
}

/**
 * Quick update of folderNames from disk without performing folder renames.
 * Used when full sync is skipped to prevent stale folderName data from being written.
 */
async function updateFolderNamesFromDisk(storyboardData) {
  try {
    const shotsDir = getShotsDir();

    // Get actual folders on disk
    const entries = await fs.readdir(shotsDir, { withFileTypes: true });
    const actualFolders = entries
      .filter(e => e.isDirectory())
      .map(e => e.name);

    // Build map of folder by ID
    const folderById = new Map();
    for (const name of actualFolders) {
      const id = extractIdFromFolder(name);
      if (id && id.length === 8) {
        folderById.set(id, name);
      }
    }

    // Update each card's folderName to match what's on disk
    for (const card of storyboardData.cards) {
      const diskFolder = folderById.get(card.id);
      if (diskFolder && diskFolder !== card.folderName) {
        console.log(`  [Sync-Quick] Updating folderName: ${card.folderName} -> ${diskFolder}`);

        // Update thumbnailPath to use new folder name
        if (card.thumbnailPath && card.thumbnailPath.startsWith('shots/')) {
          card.thumbnailPath = card.thumbnailPath.replace(
            `shots/${card.folderName}`,
            `shots/${diskFolder}`
          );
        }

        card.folderName = diskFolder;
      }
    }
  } catch (err) {
    console.error('[Sync-Quick] Error updating folderNames from disk:', err.message);
  }
}

/**
 * Synchronize shot folders and thumbnail paths with current storyboard data.
 * This ensures that if folders were renamed on disk (e.g. via reorder), 
 * the storyboard data (especially from a restored snapshot) points to the correct paths.
 */
let isSyncing = false;
async function syncFoldersWithStoryboard(storyboardData) {
  if (isSyncing) {
    console.log('[Sync] Synchronization already in progress, updating folderNames from disk only.');
    // Even when skipping full sync, update folderNames from disk to prevent stale data
    await updateFolderNamesFromDisk(storyboardData);
    return;
  }

  isSyncing = true;
  try {
    const shotsDir = getShotsDir();

    console.log(`[Sync] Starting synchronization for project: ${activeProject}`);

    // 1. Get all actual folders on disk
    let actualFolders = [];
    try {
      const entries = await fs.readdir(shotsDir, { withFileTypes: true });
      actualFolders = entries
        .filter(e => e.isDirectory())
        .map(e => e.name);
    } catch (err) {
      console.error('[Sync] Error reading shots directory:', err);
      return;
    }

    // 2. Map folders by their shot ID
    // Note: If multiple folders have the same ID, we take the one that looks most "correct" 
    // or just the first one we find.
    const folderById = new Map();
    for (const name of actualFolders) {
      const id = extractIdFromFolder(name);
      if (id && id.length === 8) {
        if (!folderById.has(id)) {
          folderById.set(id, name);
        } else {
          console.warn(`[Sync] Duplicate folder for ID ${id} found: ${name}. Existing: ${folderById.get(id)}`);
          // We'll keep the first one found, but we might want to cleanup later.
        }
      }
    }

    // 3. Phase 1: Move folders to temporary names to avoid collisions during multi-swap
    const renamesRequested = []; // { id, oldName, tempName, finalName }

    for (const card of storyboardData.cards) {
      const expectedPosition = isBenchCard(card) ? 0 : card.gridPosition;
      const expectedName = buildFolderName(expectedPosition, card.title, card.id);
      const currentOnDisk = folderById.get(card.id);

      if (currentOnDisk) {
        if (currentOnDisk !== expectedName) {
          const tempName = `_sync_temp_${card.id}_${Date.now()}`;
          renamesRequested.push({
            id: card.id,
            oldName: currentOnDisk,
            tempName,
            finalName: expectedName,
            card
          });
        } else {
          // Name is already perfect
          card.folderName = expectedName;
        }
      } else {
        console.warn(`[Sync] Folder for ID ${card.id} ("${card.title}") not found on disk.`);
        // Don't update folderName - keep existing value to avoid orphaning data
        // The folder might exist under a different name that couldn't be matched
      }
    }

    // 4. Phase 2: Perform renames to TEMP
    for (const r of renamesRequested) {
      try {
        console.log(`  [Sync] Phase 1 (Temp): ${r.oldName} -> ${r.tempName}`);
        unwatchShotFolder(r.oldName);

        // Attempt rename with potential retry for Windows lock issues
        let success = false;
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            await fs.rename(path.join(shotsDir, r.oldName), path.join(shotsDir, r.tempName));
            success = true;
            break;
          } catch (renErr) {
            if (attempt < 2) {
              console.warn(`  [Sync] Rename attempt ${attempt + 1} failed for ${r.oldName}, retrying in 100ms...`);
              await new Promise(resolve => setTimeout(resolve, 100));
            } else {
              throw renErr;
            }
          }
        }
      } catch (err) {
        console.error(`  [Sync] Phase 1 failed for ${r.oldName}: ${err.message}`);
        r.failed = true;
        // Re-watch if rename failed
        await watchShotFolder(r.oldName);
      }
    }

    // 5. Phase 3: Perform renames from TEMP to FINAL
    for (const r of renamesRequested) {
      if (r.failed) continue;
      try {
        console.log(`  [Sync] Phase 2 (Final): ${r.tempName} -> ${r.finalName}`);

        // Final rename check: if target exists (rare but possible), move it to a backup/conflict name instead of crashing
        try {
          await fs.access(path.join(shotsDir, r.finalName));
          const conflictName = `${r.finalName}_conflict_${Date.now()}`;
          console.warn(`  [Sync] POSITIVE COLLISION: ${r.finalName} already exists. Moving existing to ${conflictName}`);
          await fs.rename(path.join(shotsDir, r.finalName), path.join(shotsDir, conflictName));
        } catch {
          // Target doesn't exist, good
        }

        await fs.rename(path.join(shotsDir, r.tempName), path.join(shotsDir, r.finalName));
        await watchShotFolder(r.finalName);
        r.card.folderName = r.finalName;
      } catch (err) {
        console.error(`  [Sync] Phase 2 failed for ${r.tempName}: ${err.message}`);
        // Try to recover by moving back to old name if possible
        try {
          await fs.rename(path.join(shotsDir, r.tempName), path.join(shotsDir, r.oldName));
          await watchShotFolder(r.oldName);
          r.card.folderName = r.oldName;
        } catch {
          // Stuck in temp name
          r.card.folderName = r.tempName;
        }
      }
    }

    // 6. Update all thumbnail paths for all cards
    for (const card of storyboardData.cards) {
      if (card.thumbnailPath && card.folderName && card.thumbnailPath.startsWith('shots/')) {
        // Handle both versioned and legacy path structures:
        // - Versioned: shots/OLD_FOLDER/v01/images/FILE -> shots/NEW_FOLDER/v01/images/FILE
        // - Versioned: shots/OLD_FOLDER/v01/videos/FILE -> shots/NEW_FOLDER/v01/videos/FILE
        // - Legacy: shots/OLD_FOLDER/images/FILE -> shots/NEW_FOLDER/images/FILE
        // - Legacy: shots/OLD_FOLDER/videos/FILE -> shots/NEW_FOLDER/videos/FILE
        
        // Try versioned pattern first: shots/FOLDER/VERSION/images|videos/FILE
        const versionedMatch = card.thumbnailPath.match(/shots\/[^/]+\/(v\d{2})\/(images|videos)\/(.+)$/);
        if (versionedMatch) {
          const version = versionedMatch[1];
          const mediaDir = versionedMatch[2];
          const fileName = versionedMatch[3];
          card.thumbnailPath = `shots/${card.folderName}/${version}/${mediaDir}/${fileName}`;
        } else {
          // Try legacy pattern: shots/FOLDER/images|videos/FILE
          const legacyMatch = card.thumbnailPath.match(/shots\/[^/]+\/(images|videos)\/(.+)$/);
          if (legacyMatch) {
            const mediaDir = legacyMatch[1];
            const fileName = legacyMatch[2];
            card.thumbnailPath = `shots/${card.folderName}/${mediaDir}/${fileName}`;
          } else {
            // Fallback for non-standard paths - keep the file path suffix
            const parts = card.thumbnailPath.split('/');
            const fileName = parts[parts.length - 1];
            const mediaDir = parts.includes('videos') ? 'videos' : 'images';
            // Check if there's a version in the path
            const versionPart = parts.find(p => /^v\d{2}$/.test(p));
            if (versionPart) {
              card.thumbnailPath = `shots/${card.folderName}/${versionPart}/${mediaDir}/${fileName}`;
            } else {
              card.thumbnailPath = `shots/${card.folderName}/${mediaDir}/${fileName}`;
            }
          }
        }
      }
    }

    console.log('[Sync] Synchronization complete.');
  } catch (err) {
    console.error('[Sync] Fatal error during synchronization:', err);
  } finally {
    isSyncing = false;
  }
}

// ============ AUTO-THUMBNAIL WATCHER ============

const watchedFolders = new Map(); // Track active watchers

// Check if a shot needs auto-thumbnail and set it
// Supports both versioned (v01/images/) and legacy (images/) folder structures
async function checkAndSetAutoThumbnail(shotId, folderName) {
  try {
    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === shotId);

    if (!card) return;

    // Only auto-set if no thumbnail exists
    if (card.thumbnailPath) return;

    const shotDir = path.join(getShotsDir(), folderName);

    // Try versioned structure first (look in latest version)
    const versions = await getVersionFolders(shotDir);
    if (versions.length > 0) {
      const latestVersion = versions[versions.length - 1];
      const imagesDir = path.join(shotDir, latestVersion, 'images');
      const images = await getFilesInDir(imagesDir, IMAGE_EXTENSIONS);

      if (images.length > 0) {
        images.sort();
        const firstImage = images[0];
        const thumbnailPath = `shots/${folderName}/${latestVersion}/images/${firstImage}`;

        card.thumbnailPath = thumbnailPath;
        card.updatedAt = new Date().toISOString();
        await writeStoryboard(storyboard);

        console.log(`  Auto-thumbnail: ${card.title} → ${latestVersion}/${firstImage}`);
        return;
      }
    }

    // Fall back to legacy structure (images/ at root)
    const legacyImagesDir = path.join(shotDir, 'images');
    const legacyImages = await getFilesInDir(legacyImagesDir, IMAGE_EXTENSIONS);

    if (legacyImages.length > 0) {
      legacyImages.sort();
      const firstImage = legacyImages[0];
      const thumbnailPath = `shots/${folderName}/images/${firstImage}`;

      card.thumbnailPath = thumbnailPath;
      card.updatedAt = new Date().toISOString();
      await writeStoryboard(storyboard);

      console.log(`  Auto-thumbnail: ${card.title} → ${firstImage} (legacy)`);
    }
  } catch (err) {
    console.error('Error in auto-thumbnail:', err.message);
  }
}

// Watch a shot's images folders for new files (both versioned and legacy)
async function watchShotFolder(folderName) {
  const shotDir = path.join(getShotsDir(), folderName);
  const shotId = folderName.slice(-8); // Extract ID from folder name

  // Don't duplicate watchers
  if (watchedFolders.has(folderName)) return;

  const watchers = [];

  try {
    // Watch versioned folders (v01/images, v02/images, etc.)
    const versions = await getVersionFolders(shotDir);
    for (const version of versions) {
      const versionImagesDir = path.join(shotDir, version, 'images');
      if (fsSync.existsSync(versionImagesDir)) {
        const watcher = fsSync.watch(versionImagesDir, { persistent: false }, async (eventType, filename) => {
          try {
            if (eventType === 'rename' && filename) {
              const ext = path.extname(filename).toLowerCase();
              if (IMAGE_EXTENSIONS.includes(ext)) {
                setTimeout(() => checkAndSetAutoThumbnail(shotId, folderName), 500);
              }
            }
          } catch (err) {
            console.error(`  [Watcher] Callback error for ${folderName}/${version}: ${err.message}`);
          }
        });
        watcher.on('error', () => {}); // Suppress errors
        watchers.push(watcher);
      }
    }

    // Also watch legacy images folder if it exists
    const legacyImagesDir = path.join(shotDir, 'images');
    if (fsSync.existsSync(legacyImagesDir)) {
      const watcher = fsSync.watch(legacyImagesDir, { persistent: false }, async (eventType, filename) => {
        try {
          if (eventType === 'rename' && filename) {
            const ext = path.extname(filename).toLowerCase();
            if (IMAGE_EXTENSIONS.includes(ext)) {
              setTimeout(() => checkAndSetAutoThumbnail(shotId, folderName), 500);
            }
          }
        } catch (err) {
          console.error(`  [Watcher] Callback error for ${folderName}/images: ${err.message}`);
        }
      });
      watcher.on('error', () => {}); // Suppress errors
      watchers.push(watcher);
    }

    if (watchers.length > 0) {
      watchedFolders.set(folderName, watchers);
    }
  } catch (err) {
    console.error(`  [Watcher] Failed to watch ${folderName}: ${err.message}`);
  }
}

// Stop watching a folder (used when folder is renamed)
function unwatchShotFolder(folderName) {
  const watchers = watchedFolders.get(folderName);
  if (watchers) {
    // Handle both single watcher (legacy) and array of watchers
    if (Array.isArray(watchers)) {
      watchers.forEach(w => w.close());
    } else {
      watchers.close();
    }
    watchedFolders.delete(folderName);
  }
}

// Update watcher when folder is renamed
async function updateFolderWatcher(oldFolderName, newFolderName) {
  unwatchShotFolder(oldFolderName);
  await watchShotFolder(newFolderName);
}

// Initialize watchers for all existing shots
async function initializeWatchers() {
  try {
    const storyboard = await readStoryboard();

    for (const card of storyboard.cards) {
      if (card.folderName) {
        await watchShotFolder(card.folderName);

        // Also check if thumbnail should be auto-set for existing shots
        if (!card.thumbnailPath) {
          await checkAndSetAutoThumbnail(card.id, card.folderName);
        }
      }
    }

    console.log(`  Watching ${watchedFolders.size} shot folders for auto-thumbnails`);
  } catch (err) {
    console.error('Error initializing watchers:', err.message);
  }
}

// ============ API ENDPOINTS ============

// ============ PROJECT MANAGEMENT ============

// GET /api/projects - List all available projects
app.get('/api/projects', async (req, res) => {
  try {
    await fs.mkdir(PROJECTS_DIR, { recursive: true });
    const entries = await fs.readdir(PROJECTS_DIR, { withFileTypes: true });
    const projects = entries
      .filter(e => e.isDirectory() && !e.name.startsWith('.'))
      .map(e => e.name);

    res.json({
      projects,
      active: activeProject
    });
  } catch (err) {
    console.error('Error listing projects:', err);
    res.status(500).json({ error: 'Failed to list projects' });
  }
});

// POST /api/projects - Create a new project
app.post('/api/projects', async (req, res) => {
  try {
    const { name, initialSlots = 50 } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Project name is required' });
    }

    const projectName = name.trim();
    const safeName = slugifyForFolder(projectName);
    const projectDir = path.join(PROJECTS_DIR, safeName);
    
    let parsedSlots = parseInt(initialSlots);
    if (isNaN(parsedSlots)) parsedSlots = 50;
    const slots = Math.max(0, Math.min(500, parsedSlots));

    // Check if already exists
    try {
      await fs.access(projectDir);
      return res.status(400).json({ error: 'Project already exists' });
    } catch {
      // Good - doesn't exist yet
    }

    // Create storyboard with custom initial slots
    const storyboardData = {
      ...DEFAULT_STORYBOARD,
      gridConfig: {
        ...DEFAULT_STORYBOARD.gridConfig,
        totalSlots: slots
      }
    };

    // Create project structure
    await fs.mkdir(projectDir, { recursive: true });
    await fs.mkdir(path.join(projectDir, 'shots'), { recursive: true });
    await fs.mkdir(path.join(projectDir, 'assets', 'images'), { recursive: true });
    await fs.mkdir(path.join(projectDir, 'assets', 'videos'), { recursive: true });
    
    // Create data files
    await fs.writeFile(
      path.join(projectDir, 'storyboard-data.json'),
      JSON.stringify(storyboardData, null, 2)
    );
     // Create other data files
    await fs.writeFile(path.join(projectDir, 'characters-data.json'), JSON.stringify(DEFAULT_CHARACTERS, null, 2));
    await fs.writeFile(path.join(projectDir, 'locations-data.json'), JSON.stringify(DEFAULT_LOCATIONS, null, 2));
    await fs.writeFile(path.join(projectDir, 'objects-data.json'), JSON.stringify(DEFAULT_OBJECTS, null, 2));

    res.json({ success: true, name: safeName });
  } catch (err) {
    console.error('Error creating project:', err);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// DELETE /api/projects/:name - Delete a project
app.delete('/api/projects/:name', async (req, res) => {
  const { name } = req.params;
  
  if (!name) {
    return res.status(400).json({ error: 'Project name is required' });
  }

  // Prevent deleting active project
  if (name === activeProject) {
    return res.status(400).json({ error: 'Cannot delete the active project. Switch to another project first.' });
  }

  const projectDir = path.join(PROJECTS_DIR, name);

  try {
    await fs.rm(projectDir, { recursive: true, force: true });
    console.log(`[Project] Deleted project: ${name}`);
    res.json({ message: 'Project deleted successfully' });
  } catch (err) {
    console.error('Error deleting project:', err);
    res.status(500).json({ error: 'Failed to delete project' });
  }
});

// PUT /api/projects/active - Switch to a different project
// NOTE: This route MUST come before /api/projects/:name to avoid route conflicts
app.put('/api/projects/active', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Project name is required' });
    }

    const projectDir = path.join(PROJECTS_DIR, name);

    // Verify project exists
    try {
      await fs.access(projectDir);
    } catch {
      return res.status(404).json({ error: 'Project not found' });
    }

    // Close watchers for current project
    for (const [folderName] of watchedFolders) {
      unwatchShotFolder(folderName);
    }

    // Switch project
    activeProject = name;

    // Run migration for shots in the new project (converts legacy folders to versioned structure)
    await migrateAllShotsToVersioned();

    // Initialize watchers for new project
    await initializeWatchers();

    console.log(`  Switched to project: ${activeProject}`);

    res.json({ success: true, active: activeProject });
  } catch (err) {
    console.error('Error switching project:', err);
    res.status(500).json({ error: 'Failed to switch project' });
  }
});

// PUT /api/projects/:name - Rename a project
app.put('/api/projects/:name', async (req, res) => {
  const { name: oldName } = req.params;
  const { newName } = req.body;

  if (!oldName || !newName || !newName.trim()) {
    return res.status(400).json({ error: 'Both old and new project names are required' });
  }

  const trimmedNewName = newName.trim();
  const safeNewName = trimmedNewName.replace(/[<>:"/\\|?*]/g, '-');

  if (safeNewName !== trimmedNewName) {
    return res.status(400).json({ error: 'Project name contains invalid characters' });
  }

  const oldProjectDir = path.join(PROJECTS_DIR, oldName);
  const newProjectDir = path.join(PROJECTS_DIR, safeNewName);

  try {
    // Check if old project exists
    await fs.access(oldProjectDir);

    // Check if new name already exists
    try {
      await fs.access(newProjectDir);
      return res.status(400).json({ error: 'A project with that name already exists' });
    } catch {
      // Good - new name doesn't exist
    }

    // Rename the directory
    await fs.rename(oldProjectDir, newProjectDir);

    // If this was the active project, update activeProject
    if (activeProject === oldName) {
      activeProject = safeNewName;
    }

    console.log(`[Project] Renamed project: ${oldName} -> ${safeNewName}`);
    res.json({ success: true, oldName, newName: safeNewName });
  } catch (err) {
    if (err.code === 'ENOENT') {
      return res.status(404).json({ error: 'Project not found' });
    }
    console.error('Error renaming project:', err);
    res.status(500).json({ error: 'Failed to rename project' });
  }
});

// ============ SNAPSHOT MANAGEMENT ============

function getSnapshotsDir() {
  return path.join(getProjectDir(), 'snapshots');
}

// Generate snapshot ID (timestamp-based)
function generateSnapshotId() {
  return Date.now().toString(36) + crypto.randomBytes(4).toString('hex');
}

// List all snapshots for current project
async function listSnapshots() {
  const snapshotsDir = getSnapshotsDir();
  try {
    await fs.mkdir(snapshotsDir, { recursive: true });
    const files = await fs.readdir(snapshotsDir);
    const snapshots = [];

    for (const file of files) {
      if (file.endsWith('.json')) {
        try {
          const content = await fs.readFile(path.join(snapshotsDir, file), 'utf-8');
          const snapshot = JSON.parse(content);
          snapshots.push({
            id: snapshot.id,
            name: snapshot.name,
            notes: snapshot.notes,
            createdAt: snapshot.createdAt,
            cardCount: snapshot.storyboard?.cards?.length || 0
          });
        } catch {
          // Skip invalid files
        }
      }
    }

    // Sort by creation date, newest first
    snapshots.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return snapshots;
  } catch {
    return [];
  }
}

// GET /api/snapshots - List all snapshots
app.get('/api/snapshots', async (req, res) => {
  try {
    const snapshots = await listSnapshots();
    res.json(snapshots);
  } catch (err) {
    console.error('Error listing snapshots:', err);
    res.status(500).json({ error: 'Failed to list snapshots' });
  }
});

// POST /api/snapshots - Create a new snapshot
app.post('/api/snapshots', async (req, res) => {
  try {
    const { name, notes } = req.body;
    const snapshotsDir = getSnapshotsDir();

    // Ensure snapshots directory exists
    await fs.mkdir(snapshotsDir, { recursive: true });

    // Read current storyboard
    const storyboard = await readStoryboard();

    // Create snapshot
    const id = generateSnapshotId();
    const snapshot = {
      id,
      name: name || `Snapshot ${new Date().toLocaleString()}`,
      notes: notes || '',
      createdAt: new Date().toISOString(),
      storyboard
    };

    // Save snapshot
    await fs.writeFile(
      path.join(snapshotsDir, `${id}.json`),
      JSON.stringify(snapshot, null, 2)
    );

    console.log(`  Created snapshot: ${snapshot.name}`);

    res.json({
      id: snapshot.id,
      name: snapshot.name,
      notes: snapshot.notes,
      createdAt: snapshot.createdAt,
      cardCount: storyboard.cards?.length || 0
    });
  } catch (err) {
    console.error('Error creating snapshot:', err);
    res.status(500).json({ error: 'Failed to create snapshot' });
  }
});

// GET /api/snapshots/:id - Get a specific snapshot
app.get('/api/snapshots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const snapshotPath = path.join(getSnapshotsDir(), `${id}.json`);

    const content = await fs.readFile(snapshotPath, 'utf-8');
    const snapshot = JSON.parse(content);

    res.json(snapshot);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return res.status(404).json({ error: 'Snapshot not found' });
    }
    console.error('Error reading snapshot:', err);
    res.status(500).json({ error: 'Failed to read snapshot' });
  }
});

// POST /api/snapshots/:id/restore - Restore a snapshot
app.post('/api/snapshots/:id/restore', async (req, res) => {
  try {
    const { id } = req.params;
    const snapshotPath = path.join(getSnapshotsDir(), `${id}.json`);

    // Read snapshot
    const content = await fs.readFile(snapshotPath, 'utf-8');
    const snapshot = JSON.parse(content);

    if (!snapshot.storyboard) {
      return res.status(400).json({ error: 'Invalid snapshot: no storyboard data' });
    }

    // Restore the snapshot
    await syncFoldersWithStoryboard(snapshot.storyboard);
    await writeStoryboard(snapshot.storyboard);

    console.log(`  Restored snapshot: ${snapshot.name} (Synchronized folders)`);

    res.json({
      success: true,
      restoredFrom: snapshot.name
    });
  } catch (err) {
    if (err.code === 'ENOENT') {
      return res.status(404).json({ error: 'Snapshot not found' });
    }
    console.error('Error restoring snapshot:', err);
    res.status(500).json({ error: 'Failed to restore snapshot' });
  }
});

// DELETE /api/snapshots/:id - Delete a snapshot
app.delete('/api/snapshots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const snapshotPath = path.join(getSnapshotsDir(), `${id}.json`);

    await fs.unlink(snapshotPath);

    console.log(`  Deleted snapshot: ${id}`);

    res.json({ success: true });
  } catch (err) {
    if (err.code === 'ENOENT') {
      return res.status(404).json({ error: 'Snapshot not found' });
    }
    console.error('Error deleting snapshot:', err);
    res.status(500).json({ error: 'Failed to delete snapshot' });
  }
});

// ============ STORYBOARD ENDPOINTS ============

// GET /api/storyboard - Fetch all storyboard data
app.get('/api/storyboard', async (req, res) => {
  try {
    const data = await readStoryboard();
    res.json(await addVideoPresenceToStoryboard(data));
  } catch (err) {
    console.error('Error reading storyboard:', err);
    res.status(500).json({ error: 'Failed to read storyboard data' });
  }
});

// PUT /api/storyboard - Save entire storyboard (after reorder, config change, etc.)
// Also renames folders to match new positions
app.put('/api/storyboard', async (req, res) => {
  try {
    const data = req.body;
    ensureStoryboardSlotCoverage(data);

    // Rename folders if positions/titles changed
    await syncFoldersWithStoryboard(data);

    await writeStoryboard(data);
    const responseData = await addVideoPresenceToStoryboard(data);
    res.json({ success: true, cards: responseData.cards, gridConfig: responseData.gridConfig });
  } catch (err) {
    console.error('Error saving storyboard:', err);
    res.status(500).json({ error: 'Failed to save storyboard data' });
  }
});

// POST /api/shots - Create a new shot with folder
app.post('/api/shots', async (req, res) => {
  try {
    const { title } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    // Generate unique 8-char ID
    const id = generateShortId();

    // Add card to storyboard data first to determine position
    const storyboard = await readStoryboard();

    // Find next available position
    const usedPositions = getMainStoryboardCards(storyboard.cards).map(c => c.gridPosition);
    let nextPosition = 1;
    while (usedPositions.includes(nextPosition)) {
      nextPosition++;
    }

    // Build folder name: 001_Mirror_Reflection_a3f8b2c1
    const folderName = buildFolderName(nextPosition, title.trim(), id);
    const folderPath = path.join(getShotsDir(), folderName);

    // Check if folder already exists (unlikely with UUID, but safety check)
    try {
      await fs.access(folderPath);
      return res.status(400).json({ error: 'A shot with this name already exists' });
    } catch {
      // Folder doesn't exist, good to proceed
    }

    // Create folder structure with versioned layout (v01/images, v01/videos)
    await fs.mkdir(path.join(folderPath, 'v01', 'images'), { recursive: true });
    await fs.mkdir(path.join(folderPath, 'v01', 'videos'), { recursive: true });


    const newCard = {
      id,  // 8-char stable ID
      title: title.trim(),
      gridPosition: nextPosition,
      status: 'draft',
      thumbnailPath: null,
      folderName: folderName,  // Current folder name (can change)
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    storyboard.cards.push(newCard);
    await writeStoryboard(storyboard);

    // Start watching the new shot's images folder
    await watchShotFolder(folderName);

    res.json({ ...newCard, hasVideos: false, videoCount: 0 });
  } catch (err) {
    console.error('Error creating shot:', err);
    res.status(500).json({ error: 'Failed to create shot' });
  }
});

// GET /api/shots/:id - Get shot details with version listings
app.get('/api/shots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    // Use folderName if available, fall back to legacy folderPath for old data
    const folderName = getShotFolderName(card);
    const shotDir = path.join(getShotsDir(), folderName);

    // Get versions
    const versions = await getVersionFolders(shotDir);
    
    // Get version data for each version
    const versionsData = await Promise.all(
      versions.map(v => getVersionData(shotDir, v, folderName))
    );

    // Read notes (stays at root level)
    let notes = '';
    try {
      notes = await fs.readFile(path.join(shotDir, 'notes.md'), 'utf-8');
    } catch { }

    res.json({
      ...card,
      folderName: folderName,
      versions: versionsData,
      notes
    });
  } catch (err) {
    console.error('Error getting shot:', err);
    res.status(500).json({ error: 'Failed to get shot details' });
  }
});

// Helper: Get folder path for a card (handles legacy data)
function getShotFolderName(card) {
  return card?.folderName || (card?.folderPath ? card.folderPath.replace('shots/', '') : card?.id);
}

function getFolderPath(card) {
  const folderName = getShotFolderName(card);
  return path.join(getShotsDir(), folderName);
}

function resolveProjectRelativePath(relativePath) {
  if (!relativePath || typeof relativePath !== 'string') {
    return null;
  }

  const normalized = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  const allowedRoots = ['assets/', 'shots/', 'characters/', 'locations/', 'objects/'];

  if (!allowedRoots.some(root => normalized.startsWith(root))) {
    return null;
  }

  const absolutePath = path.resolve(getProjectDir(), normalized);
  const projectRoot = path.resolve(getProjectDir());

  if (absolutePath !== projectRoot && !absolutePath.startsWith(projectRoot + path.sep)) {
    return null;
  }

  return { normalized, absolutePath };
}

function isVideoMediaPath(relativePath) {
  const ext = path.extname(String(relativePath || '')).toLowerCase();
  return VIDEO_EXTENSIONS.includes(ext);
}

function parseNumericDuration(value) {
  const duration = Number(value);
  return Number.isFinite(duration) && duration > 0 ? duration : null;
}

async function getVideoDuration(videoPath) {
  const { stdout } = await execFileAsync(
    FFPROBE_BIN,
    [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'json',
      videoPath
    ],
    { encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024 }
  );

  const data = JSON.parse(stdout || '{}');
  return parseNumericDuration(data?.format?.duration);
}

function getVideoThumbnailCandidateTimes(duration) {
  if (!Number.isFinite(duration) || duration <= 0) return [];

  let start = duration * VIDEO_THUMBNAIL_SKIP_RATIO;
  let end = duration * (1 - VIDEO_THUMBNAIL_SKIP_RATIO);

  if (duration < 2 || end <= start) {
    start = duration * 0.25;
    end = duration * 0.75;
  }

  const count = Math.max(4, Math.min(VIDEO_THUMBNAIL_SAMPLE_COUNT, Math.floor(duration * 2) || 4));
  const range = Math.max(end - start, 0.01);

  return Array.from({ length: count }, (_, index) => {
    const ratio = (index + 0.5) / count;
    return Number((start + range * ratio).toFixed(3));
  });
}

async function extractVideoSampleFrame(videoPath, time) {
  const frameSize = VIDEO_THUMBNAIL_SAMPLE_WIDTH * VIDEO_THUMBNAIL_SAMPLE_HEIGHT * 3;
  const { stdout } = await execFileAsync(
    FFMPEG_BIN,
    [
      '-hide_banner',
      '-loglevel', 'error',
      '-ss', String(time),
      '-i', videoPath,
      '-frames:v', '1',
      '-vf', `scale=${VIDEO_THUMBNAIL_SAMPLE_WIDTH}:${VIDEO_THUMBNAIL_SAMPLE_HEIGHT}:flags=fast_bilinear,format=rgb24`,
      '-f', 'rawvideo',
      'pipe:1'
    ],
    { encoding: 'buffer', timeout: 15000, maxBuffer: frameSize + 1024 }
  );

  if (!Buffer.isBuffer(stdout) || stdout.length < frameSize) {
    throw new Error('Unable to decode video frame');
  }

  return stdout.subarray(0, frameSize);
}

function scoreVideoFrame(frame) {
  const pixelCount = VIDEO_THUMBNAIL_SAMPLE_WIDTH * VIDEO_THUMBNAIL_SAMPLE_HEIGHT;
  const luma = new Float32Array(pixelCount);
  let sum = 0;
  let darkPixels = 0;
  let brightPixels = 0;

  for (let i = 0, p = 0; i < frame.length; i += 3, p++) {
    const value = 0.2126 * frame[i] + 0.7152 * frame[i + 1] + 0.0722 * frame[i + 2];
    luma[p] = value;
    sum += value;
    if (value < 18) darkPixels++;
    if (value > 238) brightPixels++;
  }

  const mean = sum / pixelCount;
  let variance = 0;
  let detail = 0;

  for (let y = 0; y < VIDEO_THUMBNAIL_SAMPLE_HEIGHT; y++) {
    for (let x = 0; x < VIDEO_THUMBNAIL_SAMPLE_WIDTH; x++) {
      const index = y * VIDEO_THUMBNAIL_SAMPLE_WIDTH + x;
      const value = luma[index];
      const delta = value - mean;
      variance += delta * delta;

      if (x > 0) detail += Math.abs(value - luma[index - 1]);
      if (y > 0) detail += Math.abs(value - luma[index - VIDEO_THUMBNAIL_SAMPLE_WIDTH]);
    }
  }

  const contrast = Math.sqrt(variance / pixelCount);
  const detailScore = detail / (pixelCount * 2);
  const darkRatio = darkPixels / pixelCount;
  const brightRatio = brightPixels / pixelCount;
  const balancedBrightness = Math.max(0, 100 - Math.abs(mean - 118) * 0.85);
  const exposurePenalty = Math.max(0, darkRatio - 0.32) * 140 + Math.max(0, brightRatio - 0.32) * 120;
  const rejectionPenalty = (mean < 20 || mean > 235 || contrast < 8) ? 100 : 0;
  const score = contrast * 1.35 + detailScore * 1.8 + balancedBrightness * 0.35 - exposurePenalty - rejectionPenalty;

  return {
    score,
    mean,
    contrast,
    detail: detailScore,
    darkRatio,
    brightRatio
  };
}

function getVideoThumbnailCachePaths(relativePath, absolutePath) {
  const stat = fsSync.statSync(absolutePath);
  const key = crypto
    .createHash('sha1')
    .update(`${relativePath}|${stat.size}|${stat.mtimeMs}`)
    .digest('hex')
    .slice(0, 12);
  const cacheDir = path.join(getAssetsDir(), 'thumbnails', key);

  return {
    key,
    cacheDir,
    posterAbsolutePath: path.join(cacheDir, 'poster.jpg'),
    metadataAbsolutePath: path.join(cacheDir, 'poster.json'),
    posterRelativePath: `assets/thumbnails/${key}/poster.jpg`
  };
}

async function extractVideoPosterFrame(videoPath, time, outputPath) {
  await fs.mkdir(path.dirname(outputPath), { recursive: true });
  await execFileAsync(
    FFMPEG_BIN,
    [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-ss', String(time),
      '-i', videoPath,
      '-frames:v', '1',
      '-vf', 'scale=960:-2',
      '-q:v', '3',
      outputPath
    ],
    { timeout: 20000, maxBuffer: 1024 * 1024 }
  );
}

async function readCachedVideoPoster(cachePaths) {
  try {
    await fs.access(cachePaths.posterAbsolutePath);
    const metadata = JSON.parse(await fs.readFile(cachePaths.metadataAbsolutePath, 'utf8'));

    if (metadata?.posterPath === cachePaths.posterRelativePath && Number.isFinite(Number(metadata?.time))) {
      return {
        posterPath: metadata.posterPath,
        time: Number(metadata.time),
        score: Number(metadata.score) || 0,
        sampledFrames: Number(metadata.sampledFrames) || 0,
        cached: true,
        method: metadata.method || 'heuristic'
      };
    }
  } catch { }

  return null;
}

async function autoSelectVideoPoster(relativePath) {
  const resolved = resolveProjectRelativePath(relativePath);

  if (!resolved || !isVideoMediaPath(resolved.normalized)) {
    throw new Error('Thumbnail path is not a supported video');
  }

  await fs.access(resolved.absolutePath);

  const cachePaths = getVideoThumbnailCachePaths(resolved.normalized, resolved.absolutePath);
  const cachedPoster = await readCachedVideoPoster(cachePaths);
  if (cachedPoster) return cachedPoster;

  const duration = await getVideoDuration(resolved.absolutePath);
  if (!duration) {
    throw new Error('Unable to read video duration');
  }

  const times = getVideoThumbnailCandidateTimes(duration);
  const candidates = [];

  for (const time of times) {
    try {
      const frame = await extractVideoSampleFrame(resolved.absolutePath, time);
      candidates.push({ time, ...scoreVideoFrame(frame) });
    } catch (err) {
      console.warn(`[Thumbnail] Failed to sample frame at ${time}s: ${err.message}`);
    }
  }

  if (candidates.length === 0) {
    throw new Error('Unable to sample video frames');
  }

  candidates.sort((a, b) => b.score - a.score);
  const best = candidates[0];

  await extractVideoPosterFrame(resolved.absolutePath, best.time, cachePaths.posterAbsolutePath);

  const result = {
    posterPath: cachePaths.posterRelativePath,
    time: best.time,
    score: best.score,
    sampledFrames: candidates.length,
    duration,
    method: 'heuristic',
    cached: false,
    createdAt: new Date().toISOString()
  };

  await fs.writeFile(cachePaths.metadataAbsolutePath, JSON.stringify(result, null, 2));
  return result;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const stringValue = String(value);

  if (/[",\r\n]/.test(stringValue)) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }

  return stringValue;
}

function getAssetIdFromRelativePath(relativePath) {
  const parts = relativePath.split('/');
  if (parts[0] === 'assets' && (parts[1] === 'images' || parts[1] === 'videos')) {
    return parts[2] || '';
  }
  return '';
}

async function getAssetMetadataForPath(relativePath) {
  const parts = relativePath.split('/');
  if (parts[0] !== 'assets' || (parts[1] !== 'images' && parts[1] !== 'videos') || !parts[2]) {
    return null;
  }

  try {
    const metadataPath = path.join(getAssetsDir(), parts[1], parts[2], 'asset.json');
    return JSON.parse(await fs.readFile(metadataPath, 'utf-8'));
  } catch {
    return null;
  }
}

// POST /api/media/resolve-path - Resolve an app media path to a local filesystem path
app.post('/api/media/resolve-path', async (req, res) => {
  try {
    const resolved = resolveProjectRelativePath(req.body?.path);

    if (!resolved) {
      return res.status(400).json({ error: 'Invalid media path' });
    }

    try {
      await fs.access(resolved.absolutePath);
    } catch {
      return res.status(404).json({ error: 'Media file not found' });
    }

    res.json({
      path: resolved.normalized,
      absolutePath: resolved.absolutePath
    });
  } catch (err) {
    console.error('Error resolving media path:', err);
    res.status(500).json({ error: 'Failed to resolve media path' });
  }
});

// POST /api/media/metadata - Return metadata for asset-pool and legacy media paths
app.post('/api/media/metadata', async (req, res) => {
  try {
    const resolved = resolveProjectRelativePath(req.body?.path);

    if (!resolved) {
      return res.status(400).json({ error: 'Invalid media path' });
    }

    try {
      await fs.access(resolved.absolutePath);
    } catch {
      return res.status(404).json({ error: 'Media file not found' });
    }

    const stat = await fs.stat(resolved.absolutePath);
    const metadata = await getAssetMetadataForPath(resolved.normalized);
    const filename = path.basename(resolved.normalized);

    res.json({
      path: resolved.normalized,
      absolutePath: resolved.absolutePath,
      filename,
      source: resolved.normalized.startsWith('assets/') ? 'asset_pool' : 'legacy_version_folder',
      size: stat.size,
      modifiedAt: stat.mtime.toISOString(),
      asset: metadata || null
    });
  } catch (err) {
    console.error('Error reading media metadata:', err);
    res.status(500).json({ error: 'Failed to read media metadata' });
  }
});

// GET /api/export/edit-manifest.csv - Export storyboard media in edit order
app.get('/api/export/edit-manifest.csv', async (req, res) => {
  try {
    const storyboard = await readStoryboard();
    const rows = [];
    const cards = [...(storyboard.cards || [])]
      .filter(card => card && card.id && !isBenchCard(card))
      .sort((a, b) => (a.gridPosition || 0) - (b.gridPosition || 0));

    for (const card of cards) {
      const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : card.id);
      const shotDir = getFolderPath(card);
      const versions = await getVersionFolders(shotDir);

      for (const version of versions) {
        const versionData = await getVersionData(shotDir, version, folderName);
        const mediaGroups = [
          { type: 'image', paths: versionData.images || [] },
          { type: 'video', paths: versionData.videos || [] }
        ];

        for (const group of mediaGroups) {
          for (let index = 0; index < group.paths.length; index++) {
            const relativePath = group.paths[index];
            const resolved = resolveProjectRelativePath(relativePath);
            const assetMetadata = await getAssetMetadataForPath(relativePath);
            const filename = path.basename(relativePath);

            rows.push({
              shot_position: card.gridPosition || '',
              shot_id: card.id,
              shot_title: card.title || '',
              status: card.status || '',
              version,
              media_type: group.type,
              media_index: index + 1,
              asset_id: getAssetIdFromRelativePath(relativePath),
              filename,
              original_filename: assetMetadata?.originalFilename || '',
              relative_path: relativePath,
              absolute_path: resolved?.absolutePath || '',
              source: relativePath.startsWith('assets/') ? 'asset_pool' : 'legacy_version_folder'
            });
          }
        }
      }
    }

    const headers = [
      'shot_position',
      'shot_id',
      'shot_title',
      'status',
      'version',
      'media_type',
      'media_index',
      'asset_id',
      'filename',
      'original_filename',
      'relative_path',
      'absolute_path',
      'source'
    ];
    const csv = [
      headers.join(','),
      ...rows.map(row => headers.map(header => csvEscape(row[header])).join(','))
    ].join('\r\n');
    const projectSlug = slugifyForFolder(activeProject) || 'storyboard';
    const dateSlug = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${projectSlug}_edit_manifest_${dateSlug}.csv"`);
    res.send(csv);
  } catch (err) {
    console.error('Error exporting edit manifest:', err);
    res.status(500).json({ error: 'Failed to export edit manifest' });
  }
});

// POST /api/migrate/asset-pool - Copy legacy version media into the stable asset pool
app.post('/api/migrate/asset-pool', async (req, res) => {
  try {
    const dryRun = req.body?.dryRun === true || req.query.dryRun === 'true';
    const storyboard = await readStoryboard();
    const summary = {
      dryRun,
      backup: null,
      scannedFiles: 0,
      assetsCreated: 0,
      existingAssetsLinked: 0,
      alreadyLinked: 0,
      errors: []
    };
    const cards = [...(storyboard.cards || [])]
      .filter(card => card && card.id)
      .sort((a, b) => (a.gridPosition || 0) - (b.gridPosition || 0));

    if (!dryRun) {
      summary.backup = await createPreMigrationBackup(storyboard);
    }

    for (const card of cards) {
      const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : card.id);
      const shotDir = getFolderPath(card);
      const versions = await getVersionFolders(shotDir);

      for (const version of versions) {
        const versionDir = path.join(shotDir, version);
        const mediaGroups = [
          { mediaType: 'images', extensions: ['.png', '.jpg', '.jpeg', '.webp', '.gif'] },
          { mediaType: 'videos', extensions: ['.mp4', '.webm', '.mov'] }
        ];

        for (const group of mediaGroups) {
          const mediaDir = path.join(versionDir, group.mediaType);
          const legacyFiles = await getOrderedFilesInDir(mediaDir, group.extensions);
          if (legacyFiles.length === 0) continue;

          const refs = await getVersionMediaRefs(versionDir, group.mediaType, legacyFiles);
          const linkedLegacyPaths = new Set(
            refs
              .filter(isAssetRef)
              .map(ref => ref.legacyPath)
              .filter(Boolean)
          );
          const newRefs = [];
          let nextIteration = await getNextAssetIteration(card.id, version, group.mediaType);

          for (const filename of legacyFiles) {
            const legacyRelativePath = `shots/${folderName}/${version}/${group.mediaType}/${filename}`;
            summary.scannedFiles++;

            if (linkedLegacyPaths.has(legacyRelativePath)) {
              summary.alreadyLinked++;
              continue;
            }

            const existingAsset = await findAssetByLegacyOriginalPath(group.mediaType, legacyRelativePath);
            if (existingAsset) {
              summary.existingAssetsLinked++;

              if (!dryRun) {
                newRefs.push({
                  kind: 'asset',
                  assetId: existingAsset.id,
                  legacyPath: legacyRelativePath,
                  legacyFilename: filename
                });
              }
              continue;
            }

            if (dryRun) {
              summary.assetsCreated++;
            } else {
              try {
                const asset = await createAssetFromLegacyFile(
                  card,
                  version,
                  group.mediaType,
                  path.join(mediaDir, filename),
                  filename,
                  nextIteration,
                  legacyRelativePath
                );
                nextIteration++;
                summary.assetsCreated++;
                newRefs.push({
                  kind: 'asset',
                  assetId: asset.id,
                  legacyPath: legacyRelativePath,
                  legacyFilename: filename
                });
              } catch (err) {
                summary.errors.push({
                  path: legacyRelativePath,
                  error: err.message
                });
              }
            }
          }

          if (!dryRun && newRefs.length > 0) {
            await linkAssetRefsToVersion(versionDir, group.mediaType, newRefs);
          }
        }
      }
    }

    if (!dryRun && summary.backup?.path) {
      await fs.writeFile(
        path.join(summary.backup.path, 'migration-report.json'),
        JSON.stringify(summary, null, 2)
      );
    }

    res.json(summary);
  } catch (err) {
    console.error('Error migrating media to asset pool:', err);
    res.status(500).json({ error: 'Failed to migrate media to asset pool' });
  }
});

// ============ VERSION ENDPOINTS ============

// POST /api/shots/:id/versions - Create a new version
app.post('/api/shots/:id/versions', async (req, res) => {
  try {
    const { id } = req.params;
    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);

    // Verify shot folder exists before creating version
    try {
      await fs.access(shotDir);
    } catch {
      return res.status(404).json({ error: 'Shot folder not found. The shot may need to be recreated.' });
    }

    const newVersion = await getNextVersionNumber(shotDir);
    const versionDir = path.join(shotDir, newVersion);

    // Create version folder structure
    await fs.mkdir(path.join(versionDir, 'images'), { recursive: true });
    await fs.mkdir(path.join(versionDir, 'videos'), { recursive: true });

    console.log(`  Created version ${newVersion} for shot: ${card.title}`);

    res.json({
      success: true,
      version: newVersion
    });
  } catch (err) {
    console.error('Error creating version:', err);
    res.status(500).json({ error: 'Failed to create version' });
  }
});

// POST /api/shots/:id/versions/:version/prompt/:type - Save prompt from clipboard (appends with timestamp)
app.post('/api/shots/:id/versions/:version/prompt/:type', async (req, res) => {
  try {
    const { id, version, type } = req.params;
    const { content } = req.body;

    if (type !== 'image' && type !== 'video') {
      return res.status(400).json({ error: 'Type must be "image" or "video"' });
    }

    if (!content || typeof content !== 'string') {
      return res.status(400).json({ error: 'Content is required' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const versionDir = path.join(shotDir, version);

    // Check version exists
    try {
      await fs.access(versionDir);
    } catch {
      return res.status(404).json({ error: 'Version not found' });
    }

    const filename = `${type}_prompt.md`;
    const promptPath = path.join(versionDir, filename);

    // Create new timestamped block
    const newBlock = createPromptBlock(content);

    // Read existing content and append, or create new file
    let existingContent = '';
    try {
      existingContent = await fs.readFile(promptPath, 'utf-8');
    } catch {
      // File doesn't exist, start fresh
    }

    const updatedContent = newBlock + existingContent;
    await fs.writeFile(promptPath, updatedContent);

    console.log(`  Appended ${type} prompt for ${card.title} ${version}`);

    res.json({ success: true, filename });
  } catch (err) {
    console.error('Error saving prompt:', err);
    res.status(500).json({ error: 'Failed to save prompt' });
  }
});

// GET /api/shots/:id/versions/:version/prompt/:type - Get prompt content with parsed blocks
app.get('/api/shots/:id/versions/:version/prompt/:type', async (req, res) => {
  try {
    const { id, version, type } = req.params;

    if (type !== 'image' && type !== 'video') {
      return res.status(400).json({ error: 'Type must be "image" or "video"' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const filename = `${type}_prompt.md`;
    const promptPath = path.join(shotDir, version, filename);

    try {
      const content = await fs.readFile(promptPath, 'utf-8');
      const blocks = parsePromptBlocks(content);
      res.json({ content, blocks });
    } catch {
      res.status(404).json({ error: 'Prompt not found' });
    }
  } catch (err) {
    console.error('Error getting prompt:', err);
    res.status(500).json({ error: 'Failed to get prompt' });
  }
});

// DELETE /api/shots/:id/versions/:version/prompt/:type/block/:blockId - Delete a prompt block
app.delete('/api/shots/:id/versions/:version/prompt/:type/block/:blockId', async (req, res) => {
  try {
    const { id, version, type, blockId } = req.params;

    if (type !== 'image' && type !== 'video') {
      return res.status(400).json({ error: 'Type must be "image" or "video"' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const filename = `${type}_prompt.md`;
    const promptPath = path.join(shotDir, version, filename);

    try {
      const content = await fs.readFile(promptPath, 'utf-8');
      const updatedContent = removePromptBlock(content, blockId);

      if (updatedContent === content) {
        return res.status(404).json({ error: 'Block not found' });
      }

      // If no content left, delete the file
      if (!updatedContent.trim()) {
        await fs.unlink(promptPath);
        console.log(`  Deleted ${type} prompt file for ${card.title} ${version}`);
      } else {
        await fs.writeFile(promptPath, updatedContent + '\n');
        console.log(`  Removed block ${blockId} from ${type} prompt for ${card.title} ${version}`);
      }

      res.json({ success: true });
    } catch (readErr) {
      if (readErr.code === 'ENOENT') {
        return res.status(404).json({ error: 'Prompt not found' });
      }
      throw readErr;
    }
  } catch (err) {
    console.error('Error deleting prompt block:', err);
    res.status(500).json({ error: 'Failed to delete prompt block' });
  }
});

// POST /api/shots/:id/versions/:version/upload/:mediaType - Upload files to specific version
app.post('/api/shots/:id/versions/:version/upload/:mediaType', async (req, res, next) => {
  try {
    const { id, version, mediaType } = req.params;

    if (mediaType !== 'images' && mediaType !== 'videos') {
      return res.status(400).json({ error: 'mediaType must be "images" or "videos"' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const versionDir = path.join(shotDir, version);

    // Check version exists
    try {
      await fs.access(versionDir);
    } catch {
      return res.status(404).json({ error: 'Version not found' });
    }

    const uploadDir = path.join(getProjectDir(), '.upload-tmp');
    await fs.mkdir(uploadDir, { recursive: true });

    // Set upload parameters for multer
    req.uploadDir = uploadDir;
    req.uploadType = mediaType;
    req.uploadMode = 'asset-pool';

    // Process upload
    upload.array('files', 20)(req, res, async (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message });
      }

      try {
        const startIteration = await getNextAssetIteration(id, version, mediaType);
        const uploadedFiles = [];

        for (let index = 0; index < req.files.length; index++) {
          const asset = await createAssetFromUploadedFile(
            card,
            version,
            mediaType,
            req.files[index],
            startIteration + index
          );

          uploadedFiles.push({
            id: asset.id,
            filename: asset.filename,
            originalFilename: asset.originalFilename,
            path: asset.path,
            size: asset.size
          });
        }

        await linkAssetsToVersion(versionDir, mediaType, uploadedFiles);

        if (mediaType === 'images' && !card.thumbnailPath && uploadedFiles.length > 0) {
          card.thumbnailPath = uploadedFiles[0].path;
          card.updatedAt = new Date().toISOString();
          await writeStoryboard(storyboard);
        }

        console.log(`  Uploaded ${uploadedFiles.length} ${mediaType} to asset pool for ${card.title} ${version}`);

        res.json({
          success: true,
          files: uploadedFiles
        });
      } catch (assetErr) {
        console.error('Asset creation error:', assetErr);
        return res.status(500).json({ error: 'Failed to create asset files' });
      }
    });
  } catch (err) {
    console.error('Error preparing upload:', err);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// DELETE /api/shots/:id/versions/:version - Delete a version folder
app.delete('/api/shots/:id/versions/:version', async (req, res) => {
  try {
    const { id, version } = req.params;

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const versionDir = path.join(shotDir, version);

    // Check version exists
    try {
      await fs.access(versionDir);
    } catch {
      return res.status(404).json({ error: 'Version not found' });
    }

    // Delete the version folder recursively
    await fs.rm(versionDir, { recursive: true, force: true });
    
    console.log(`  Deleted version ${version} for shot: ${card.title}`);

    res.json({ success: true, version });
  } catch (err) {
    console.error('Error deleting version:', err);
    res.status(500).json({ error: 'Failed to delete version' });
  }
});

// DELETE /api/shots/:id/versions/:version/media/:type - Delete a media file
app.delete('/api/shots/:id/versions/:version/media/:type', async (req, res) => {
  try {
    const { id, version, type } = req.params;
    const { path: filePath } = req.body;

    if (type !== 'image' && type !== 'video') {
      return res.status(400).json({ error: 'type must be "image" or "video"' });
    }

    if (!filePath) {
      return res.status(400).json({ error: 'path is required' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const mediaType = type === 'image' ? 'images' : 'videos';
    const shotDir = getFolderPath(card);
    const versionDir = path.join(shotDir, version);
    const filename = path.basename(filePath);
    const clearThumbnailIfSelected = async () => {
      if (card.thumbnailPath !== filePath) return false;

      card.thumbnailPath = null;
      card.thumbnailPosterPath = null;
      card.thumbnailTime = null;
      card.thumbnailAnalysis = null;
      card.updatedAt = new Date().toISOString();
      await writeStoryboard(storyboard);
      return true;
    };

    if (filePath.startsWith(`assets/${mediaType}/`)) {
      const parts = filePath.split('/');
      const assetId = parts[2];

      if (!assetId) {
        return res.status(400).json({ error: 'Invalid asset path' });
      }

      await unlinkMediaFromVersion(versionDir, mediaType, assetId);
      const thumbnailCleared = await clearThumbnailIfSelected();
      console.log(`  Unlinked ${type} asset: ${assetId} from ${card.title} ${version}`);
      return res.json({ success: true, path: filePath, deletedFromDisk: false, thumbnailCleared });
    }

    const fullPath = path.join(shotDir, version, mediaType, filename);

    // Delete the file
    try {
      await fs.unlink(fullPath);
      await unlinkMediaFromVersion(versionDir, mediaType, filename);
      const thumbnailCleared = await clearThumbnailIfSelected();
      console.log(`  Deleted ${type}: ${filename} from ${card.title} ${version}`);
      res.json({ success: true, path: filePath, thumbnailCleared });
    } catch (err) {
      if (err.code === 'ENOENT') {
        return res.status(404).json({ error: 'File not found' });
      }
      throw err;
    }
  } catch (err) {
    console.error('Error deleting media:', err);
    res.status(500).json({ error: 'Failed to delete media' });
  }
});

// PUT /api/shots/:id/versions/:version/reorder/:mediaType - Reorder images or videos in a version
app.put('/api/shots/:id/versions/:version/reorder/:mediaType', async (req, res) => {
  try {
    const { id, version, mediaType } = req.params;
    const { filenames } = req.body;

    if (mediaType !== 'images' && mediaType !== 'videos') {
      return res.status(400).json({ error: 'mediaType must be "images" or "videos"' });
    }

    if (!Array.isArray(filenames)) {
      return res.status(400).json({ error: 'filenames must be an array' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const versionDir = path.join(shotDir, version);
    const mediaDir = path.join(shotDir, version, mediaType);

    const legacyFiles = await getFilesInDir(mediaDir,
      mediaType === 'images'
        ? ['.png', '.jpg', '.jpeg', '.webp', '.gif']
        : ['.mp4', '.webm', '.mov']
    );
    const currentRefs = await getVersionMediaRefs(versionDir, mediaType, legacyFiles);
    const refsByFilename = new Map();

    for (const ref of currentRefs) {
      if (isLegacyRef(ref) && legacyFiles.includes(ref.filename)) {
        refsByFilename.set(ref.filename, ref);
        continue;
      }

      if (isAssetRef(ref)) {
        const asset = await readAsset(mediaType, ref.assetId);
        if (asset) {
          refsByFilename.set(asset.filename, ref);
        }
      }
    }

    const invalidFiles = filenames.filter(f => !refsByFilename.has(f));
    if (invalidFiles.length > 0) {
      return res.status(400).json({ error: `Invalid filenames: ${invalidFiles.join(', ')}` });
    }

    const orderedRefs = filenames.map(filename => refsByFilename.get(filename));
    const legacyOrder = orderedRefs.filter(isLegacyRef).map(ref => ref.filename);
    const manifest = await readVersionMediaManifest(versionDir);

    manifest[mediaType] = orderedRefs;
    await writeVersionMediaManifest(versionDir, manifest);

    if (legacyOrder.length > 0) {
      await saveFileOrder(mediaDir, legacyOrder);
    }

    console.log(`  Reordered ${mediaType} in ${card.title} ${version}: ${filenames.length} files`);

    res.json({ success: true, filenames });
  } catch (err) {
    console.error('Error reordering media:', err);
    res.status(500).json({ error: 'Failed to reorder media' });
  }
});

// PUT /api/shots/:id/notes - Update notes.md (at shot root)
app.put('/api/shots/:id/notes', async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    await fs.writeFile(path.join(shotDir, 'notes.md'), content);

    card.updatedAt = new Date().toISOString();
    await writeStoryboard(storyboard);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving notes:', err);
    res.status(500).json({ error: 'Failed to save notes' });
  }
});

// DEPRECATED: Keep old prompts endpoint for backward compatibility during transition
app.put('/api/shots/:id/prompts', async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    // Save to notes.md instead (prompts.md is deprecated)
    await fs.writeFile(path.join(shotDir, 'notes.md'), content);

    card.updatedAt = new Date().toISOString();
    await writeStoryboard(storyboard);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving prompts:', err);
    res.status(500).json({ error: 'Failed to save prompts' });
  }
});

// PUT /api/shots/:id/title - Update shot title (also updates markdown files and renames folder)
app.put('/api/shots/:id/title', async (req, res) => {
  try {
    const { id } = req.params;
    const { title } = req.body;

    if (!title || !title.trim()) {
      return res.status(400).json({ error: 'Title is required' });
    }

    const newTitle = title.trim();

    // Update storyboard data
    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    // Save old folder name before any changes
    const oldFolderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : id);
    const oldShotDir = path.join(getShotsDir(), oldFolderName);

    // Build new folder name with same ID but updated title
    const newFolderName = buildFolderName(card.gridPosition, newTitle, id);
    const newShotDir = path.join(getShotsDir(), newFolderName);

    // Rename folder if it changed
    if (oldFolderName !== newFolderName) {
      try {
        // Close watcher BEFORE rename to release file handle on Windows
        unwatchShotFolder(oldFolderName);

        await fs.rename(oldShotDir, newShotDir);

        // Update thumbnail path if it exists
        if (card.thumbnailPath && card.thumbnailPath.startsWith('shots/')) {
          card.thumbnailPath = card.thumbnailPath.replace(`shots/${oldFolderName}`, `shots/${newFolderName}`);
        }

        card.folderName = newFolderName;

        // Start watching the new folder path
        await watchShotFolder(newFolderName);
      } catch (err) {
        // Re-watch the old folder if rename failed
        await watchShotFolder(oldFolderName);
        console.warn('Could not rename folder:', err.message);
        // Continue anyway - the folder might not exist yet
      }
    }

    card.title = newTitle;
    card.updatedAt = new Date().toISOString();

    // Update prompts.md - replace first heading
    try {
      const promptsPath = path.join(newShotDir, 'prompts.md');
      let promptsContent = await fs.readFile(promptsPath, 'utf-8');
      promptsContent = promptsContent.replace(/^# .+$/m, `# ${newTitle}`);
      await fs.writeFile(promptsPath, promptsContent);
    } catch (err) {
      console.warn('Could not update prompts.md title:', err.message);
    }

    // Update notes.md - replace first heading
    try {
      const notesPath = path.join(newShotDir, 'notes.md');
      let notesContent = await fs.readFile(notesPath, 'utf-8');
      notesContent = notesContent.replace(/^# .+$/m, `# ${newTitle} - Notes`);
      await fs.writeFile(notesPath, notesContent);
    } catch (err) {
      console.warn('Could not update notes.md title:', err.message);
    }

    await writeStoryboard(storyboard);

    res.json({ success: true, title: newTitle, folderName: card.folderName });
  } catch (err) {
    console.error('Error updating title:', err);
    res.status(500).json({ error: 'Failed to update title' });
  }
});

// PUT /api/shots/:id/thumbnail - Set thumbnail for a shot
app.put('/api/shots/:id/thumbnail', async (req, res) => {
  try {
    const { id } = req.params;
    const { thumbnailPath } = req.body;

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    card.thumbnailPath = thumbnailPath;
    card.thumbnailPosterPath = null;
    card.thumbnailTime = null;
    card.thumbnailAnalysis = null;

    let thumbnailAnalysis = null;

    if (thumbnailPath && isVideoMediaPath(thumbnailPath)) {
      try {
        thumbnailAnalysis = await autoSelectVideoPoster(thumbnailPath);
        card.thumbnailPosterPath = thumbnailAnalysis.posterPath;
        card.thumbnailTime = thumbnailAnalysis.time;
        card.thumbnailAnalysis = {
          method: thumbnailAnalysis.method,
          score: thumbnailAnalysis.score,
          sampledFrames: thumbnailAnalysis.sampledFrames,
          duration: thumbnailAnalysis.duration,
          cached: thumbnailAnalysis.cached,
          updatedAt: new Date().toISOString()
        };
      } catch (analysisErr) {
        console.warn(`[Thumbnail] Smart poster selection failed for ${thumbnailPath}: ${analysisErr.message}`);
        thumbnailAnalysis = {
          success: false,
          error: analysisErr.message
        };
      }
    }

    card.updatedAt = new Date().toISOString();
    await writeStoryboard(storyboard);

    res.json({
      success: true,
      thumbnailPath: card.thumbnailPath,
      thumbnailPosterPath: card.thumbnailPosterPath,
      thumbnailTime: card.thumbnailTime,
      thumbnailAnalysis
    });
  } catch (err) {
    console.error('Error setting thumbnail:', err);
    res.status(500).json({ error: 'Failed to set thumbnail' });
  }
});

// DELETE /api/shots/:id - Delete a shot
app.delete('/api/shots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { deleteFolder, keepSlot } = req.query;

    const storyboard = await readStoryboard();
    const cardIndex = storyboard.cards.findIndex(c => c.id === id);

    if (cardIndex === -1) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const card = storyboard.cards[cardIndex];
    const shotDir = getFolderPath(card);
    const deletedPosition = card.gridPosition;
    const wasBenched = isBenchCard(card);

    // Remove from storyboard
    storyboard.cards.splice(cardIndex, 1);
    if (!wasBenched && keepSlot !== 'true' && Number.isInteger(deletedPosition)) {
      storyboard.cards.forEach(item => {
        if (!isBenchCard(item) && item.gridPosition > deletedPosition) {
          item.gridPosition--;
        }
      });
      storyboard.gridConfig.totalSlots = Math.max(0, storyboard.gridConfig.totalSlots - 1);
      await syncFoldersWithStoryboard(storyboard);
    }

    await writeStoryboard(storyboard);

    // Optionally delete folder
    if (deleteFolder === 'true') {
      await fs.rm(shotDir, { recursive: true, force: true });
    }

    const responseData = await addVideoPresenceToStoryboard(storyboard);

    res.json({
      success: true,
      cards: responseData.cards,
      gridConfig: responseData.gridConfig
    });
  } catch (err) {
    console.error('Error deleting shot:', err);
    res.status(500).json({ error: 'Failed to delete shot' });
  }
});

// GET /api/shots/:id/thumbnail-candidates - Get available images for thumbnail selection
app.get('/api/shots/:id/thumbnail-candidates', async (req, res) => {
  try {
    const { id } = req.params;

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    const folderName = getShotFolderName(card);

    const images = (await getFilesInDir(path.join(shotDir, 'images'), IMAGE_EXTENSIONS))
      .map(f => `shots/${folderName}/images/${f}`);
    const versions = await getVersionFolders(shotDir);

    for (const version of versions) {
      const versionDir = path.join(shotDir, version);
      const versionImages = await resolveVersionMediaPaths(versionDir, version, folderName, 'images', IMAGE_EXTENSIONS);
      images.push(...versionImages);
    }

    res.json(images);
  } catch (err) {
    console.error('Error getting thumbnail candidates:', err);
    res.status(500).json({ error: 'Failed to get thumbnail candidates' });
  }
});

// POST /api/shots/:id/upload/:type - Upload files (images or videos) to a shot's LATEST VERSION
app.post('/api/shots/:id/upload/:type', async (req, res, next) => {
  try {
    const { id, type } = req.params;

    if (type !== 'images' && type !== 'videos') {
      return res.status(400).json({ error: 'Type must be "images" or "videos"' });
    }

    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const shotDir = getFolderPath(card);
    
    // Get the latest version, or create v01 if none exists
    let versions = await getVersionFolders(shotDir);
    let latestVersion = versions.length > 0 ? versions[versions.length - 1] : null;
    
    if (!latestVersion) {
      // Create v01 if no versions exist
      latestVersion = 'v01';
      await fs.mkdir(path.join(shotDir, latestVersion), { recursive: true });
      console.log(`  Created ${latestVersion} for ${card.title} (first upload)`);
    }
    
    const versionDir = path.join(shotDir, latestVersion);
    const uploadDir = path.join(getProjectDir(), '.upload-tmp');

    // Ensure directory exists
    await fs.mkdir(uploadDir, { recursive: true });

    // Set upload parameters for multer
    req.uploadDir = uploadDir;
    req.uploadType = type;
    req.uploadMode = 'asset-pool';

    // Process upload
    upload.array('files', 20)(req, res, async (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message });
      }

      try {
        const startIteration = await getNextAssetIteration(id, latestVersion, type);
        const uploadedFiles = [];

        for (let index = 0; index < req.files.length; index++) {
          const asset = await createAssetFromUploadedFile(
            card,
            latestVersion,
            type,
            req.files[index],
            startIteration + index
          );

          uploadedFiles.push({
            id: asset.id,
            filename: asset.filename,
            originalFilename: asset.originalFilename,
            path: asset.path,
            size: asset.size
          });
        }

        await linkAssetsToVersion(versionDir, type, uploadedFiles);

        if (type === 'images' && !card.thumbnailPath && uploadedFiles.length > 0) {
          card.thumbnailPath = uploadedFiles[0].path;
          card.updatedAt = new Date().toISOString();
          await writeStoryboard(storyboard);
        }

        console.log(`  Uploaded ${uploadedFiles.length} ${type} to asset pool for ${card.title} (${latestVersion})`);

        res.json({
          success: true,
          files: uploadedFiles,
          version: latestVersion
        });
      } catch (assetErr) {
        console.error('Asset creation error:', assetErr);
        return res.status(500).json({ error: 'Failed to create asset files' });
      }
    });
  } catch (err) {
    console.error('Error preparing upload:', err);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// ============ CHARACTERS ENDPOINTS ============

// GET /api/characters - List all characters
app.get('/api/characters', async (req, res) => {
  try {
    const data = await readCharacters();
    res.json(data);
  } catch (err) {
    console.error('Error reading characters:', err);
    res.status(500).json({ error: 'Failed to read characters data' });
  }
});

// POST /api/characters - Create a new character
app.post('/api/characters', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const id = generateShortId();
    const folderName = buildEntityFolderName(name.trim(), id);
    const folderPath = path.join(getCharactersDir(), folderName);

    // Create folder structure
    await fs.mkdir(path.join(folderPath, 'images'), { recursive: true });

    // Create template description.md
    const descriptionContent = `# ${name}

## Appearance

[Describe physical features, clothing, distinctive characteristics]

## Personality

[Key personality traits relevant to visual representation]

## Visual Notes

[Specific details for AI image generation - colors, textures, style cues]
`;

    await fs.writeFile(path.join(folderPath, 'description.md'), descriptionContent);

    const newItem = {
      id,
      name: name.trim(),
      folderName,
      thumbnailPath: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const data = await readCharacters();
    data.items.push(newItem);
    await writeCharacters(data);

    console.log(`  Created character: ${name}`);

    res.json(newItem);
  } catch (err) {
    console.error('Error creating character:', err);
    res.status(500).json({ error: 'Failed to create character' });
  }
});

// PUT /api/characters/reorder - Reorder characters
app.put('/api/characters/reorder', async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids)) {
      return res.status(400).json({ error: 'ids must be an array' });
    }

    const data = await readCharacters();
    
    // Create a map for quick lookup
    const itemMap = new Map(data.items.map(item => [item.id, item]));
    
    // Reconstruct items array in new order
    const newItems = [];
    ids.forEach(id => {
      if (itemMap.has(id)) {
        newItems.push(itemMap.get(id));
        itemMap.delete(id);
      }
    });
    
    // Add any remaining items (in case some were missing from the ids list)
    for (const item of itemMap.values()) {
      newItems.push(item);
    }
    
    data.items = newItems;
    await writeCharacters(data);
    
    res.json({ success: true });
  } catch (err) {
    console.error('Error reordering characters:', err);
    res.status(500).json({ error: 'Failed to reorder characters' });
  }
});

// GET /api/characters/:id - Get character details with files
app.get('/api/characters/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const data = await readCharacters();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const charDir = path.join(getCharactersDir(), item.folderName);
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const images = await getOrderedFilesInDir(path.join(charDir, 'images'), imageExtensions);

    // Read description
    let description = '';
    try {
      description = await fs.readFile(path.join(charDir, 'description.md'), 'utf-8');
    } catch { }

    res.json({
      ...item,
      images: images.map(f => `characters/${item.folderName}/images/${f}`),
      description
    });
  } catch (err) {
    console.error('Error getting character:', err);
    res.status(500).json({ error: 'Failed to get character details' });
  }
});

// PUT /api/characters/:id - Update character (name, thumbnail)
app.put('/api/characters/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, thumbnailPath } = req.body;

    const data = await readCharacters();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const oldName = item.name;
    const newName = name !== undefined ? name.trim() : oldName;

    // Update thumbnail if provided
    if (thumbnailPath !== undefined) item.thumbnailPath = thumbnailPath;
    item.updatedAt = new Date().toISOString();

    // Rename folder and update description if name changed
    if (name !== undefined && newName !== oldName) {
      const oldFolderPath = path.join(getCharactersDir(), item.folderName);
      const newFolderName = buildEntityFolderName(newName, id);
      const newFolderPath = path.join(getCharactersDir(), newFolderName);

      // Rename the folder
      await fs.rename(oldFolderPath, newFolderPath);
      
      // Update the description.md header
      const descPath = path.join(newFolderPath, 'description.md');
      try {
        let desc = await fs.readFile(descPath, 'utf-8');
        // Replace the first header with new name
        desc = desc.replace(/^# .+$/m, `# ${newName}`);
        await fs.writeFile(descPath, desc);
      } catch (e) {
        console.warn('Could not update description header:', e.message);
      }

      item.folderName = newFolderName;
      item.name = newName;

      // Update thumbnail path if it exists
      if (item.thumbnailPath) {
        const filename = item.thumbnailPath.split('/').pop();
        item.thumbnailPath = `characters/${newFolderName}/images/${filename}`;
      }
      
      console.log(`  Renamed character: ${oldName} → ${newName}`);
    } else {
      item.name = newName;
    }

    await writeCharacters(data);

    res.json(item);
  } catch (err) {
    console.error('Error updating character:', err);
    res.status(500).json({ error: 'Failed to update character' });
  }
});

// DELETE /api/characters/:id - Delete character
app.delete('/api/characters/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { deleteFolder } = req.query;

    const data = await readCharacters();
    const itemIndex = data.items.findIndex(c => c.id === id);

    if (itemIndex === -1) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const item = data.items[itemIndex];

    // Optionally delete folder
    if (deleteFolder === 'true') {
      const folderPath = path.join(getCharactersDir(), item.folderName);
      await fs.rm(folderPath, { recursive: true, force: true });
      console.log(`  Deleted character folder: ${item.folderName}`);
    }

    data.items.splice(itemIndex, 1);
    await writeCharacters(data);

    console.log(`  Deleted character: ${item.name}`);

    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting character:', err);
    res.status(500).json({ error: 'Failed to delete character' });
  }
});

// PUT /api/characters/:id/description - Save description.md
app.put('/api/characters/:id/description', async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    const data = await readCharacters();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const descPath = path.join(getCharactersDir(), item.folderName, 'description.md');
    await fs.writeFile(descPath, content);

    item.updatedAt = new Date().toISOString();
    await writeCharacters(data);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving character description:', err);
    res.status(500).json({ error: 'Failed to save description' });
  }
});

// POST /api/characters/:id/upload/images - Upload images to character
app.post('/api/characters/:id/upload/images', async (req, res) => {
  try {
    const { id } = req.params;

    const data = await readCharacters();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const uploadDir = path.join(getCharactersDir(), item.folderName, 'images');
    await fs.mkdir(uploadDir, { recursive: true });

    req.uploadDir = uploadDir;
    req.uploadType = 'images';

    upload.array('files', 20)(req, res, async (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message });
      }

      const uploadedFiles = req.files.map(f => ({
        filename: f.filename,
        path: `characters/${item.folderName}/images/${f.filename}`,
        size: f.size
      }));

      console.log(`  Uploaded ${uploadedFiles.length} images to character ${item.name}`);

      // Auto-set thumbnail if not set
      if (!item.thumbnailPath && uploadedFiles.length > 0) {
        item.thumbnailPath = uploadedFiles[0].path;
        item.updatedAt = new Date().toISOString();
        await writeCharacters(data);
        console.log(`  Auto-set thumbnail for ${item.name} to ${item.thumbnailPath}`);
      }

      res.json({
        success: true,
        files: uploadedFiles
      });
    });
  } catch (err) {
    console.error('Error preparing character upload:', err);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// DELETE /api/characters/:id/images - Delete an image from character
app.delete('/api/characters/:id/images', async (req, res) => {
  try {
    const { id } = req.params;
    const { imagePath } = req.body;

    if (!imagePath) {
      return res.status(400).json({ error: 'imagePath is required' });
    }

    const data = await readCharacters();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Character not found' });
    }

    // Delete the actual file
    const fullPath = path.join(getProjectDir(), imagePath);
    try {
      await fs.unlink(fullPath);
      console.log(`  Deleted image: ${imagePath}`);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
      console.log(`  Image already deleted: ${imagePath}`);
    }

    // If this was the thumbnail, clear it
    if (item.thumbnailPath === imagePath) {
      item.thumbnailPath = null;
      item.updatedAt = new Date().toISOString();
      await writeCharacters(data);
      console.log(`  Cleared thumbnail for ${item.name}`);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting character image:', err);
    res.status(500).json({ error: 'Failed to delete image' });
  }
});

// PUT /api/characters/:id/reorder-images - Reorder images within a character
app.put('/api/characters/:id/reorder-images', async (req, res) => {
  try {
    const { id } = req.params;
    const { filenames } = req.body;

    if (!Array.isArray(filenames)) {
      return res.status(400).json({ error: 'filenames must be an array' });
    }

    const data = await readCharacters();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Character not found' });
    }

    const imagesDir = path.join(getCharactersDir(), item.folderName, 'images');
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const existingFiles = await getFilesInDir(imagesDir, imageExtensions);

    const invalidFiles = filenames.filter(f => !existingFiles.includes(f));
    if (invalidFiles.length > 0) {
      return res.status(400).json({ error: `Invalid filenames: ${invalidFiles.join(', ')}` });
    }

    await saveFileOrder(imagesDir, filenames);
    console.log(`  Reordered images for character ${item.name}: ${filenames.length} files`);

    res.json({ success: true, filenames });
  } catch (err) {
    console.error('Error reordering character images:', err);
    res.status(500).json({ error: 'Failed to reorder images' });
  }
});

// ============ LOCATIONS ENDPOINTS ============

// GET /api/locations - List all locations
app.get('/api/locations', async (req, res) => {
  try {
    const data = await readLocations();
    res.json(data);
  } catch (err) {
    console.error('Error reading locations:', err);
    res.status(500).json({ error: 'Failed to read locations data' });
  }
});

// POST /api/locations - Create a new location
app.post('/api/locations', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const id = generateShortId();
    const folderName = buildEntityFolderName(name.trim(), id);
    const folderPath = path.join(getLocationsDir(), folderName);

    // Create folder structure
    await fs.mkdir(path.join(folderPath, 'images'), { recursive: true });

    // Create template description.md
    const descriptionContent = `# ${name}

## Setting

[Describe the environment, architecture, key features]

## Atmosphere

[Mood, lighting, time of day, weather conditions]

## Visual Notes

[Specific details for AI image generation - colors, textures, style cues]
`;

    await fs.writeFile(path.join(folderPath, 'description.md'), descriptionContent);

    const newItem = {
      id,
      name: name.trim(),
      folderName,
      thumbnailPath: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const data = await readLocations();
    data.items.push(newItem);
    await writeLocations(data);

    console.log(`  Created location: ${name}`);

    res.json(newItem);
  } catch (err) {
    console.error('Error creating location:', err);
    res.status(500).json({ error: 'Failed to create location' });
  }
});

// PUT /api/locations/reorder - Reorder locations
app.put('/api/locations/reorder', async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids)) {
      return res.status(400).json({ error: 'ids must be an array' });
    }

    const data = await readLocations();
    
    // Create a map for quick lookup
    const itemMap = new Map(data.items.map(item => [item.id, item]));
    
    // Reconstruct items array in new order
    const newItems = [];
    ids.forEach(id => {
      if (itemMap.has(id)) {
        newItems.push(itemMap.get(id));
        itemMap.delete(id);
      }
    });
    
    // Add any remaining items
    for (const item of itemMap.values()) {
      newItems.push(item);
    }
    
    data.items = newItems;
    await writeLocations(data);
    
    res.json({ success: true });
  } catch (err) {
    console.error('Error reordering locations:', err);
    res.status(500).json({ error: 'Failed to reorder locations' });
  }
});

// GET /api/locations/:id - Get location details with files
app.get('/api/locations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const data = await readLocations();
    const item = data.items.find(l => l.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const locDir = path.join(getLocationsDir(), item.folderName);
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const images = await getOrderedFilesInDir(path.join(locDir, 'images'), imageExtensions);

    // Read description
    let description = '';
    try {
      description = await fs.readFile(path.join(locDir, 'description.md'), 'utf-8');
    } catch { }

    res.json({
      ...item,
      images: images.map(f => `locations/${item.folderName}/images/${f}`),
      description
    });
  } catch (err) {
    console.error('Error getting location:', err);
    res.status(500).json({ error: 'Failed to get location details' });
  }
});

// PUT /api/locations/:id - Update location (name, thumbnail)
app.put('/api/locations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, thumbnailPath } = req.body;

    const data = await readLocations();
    const item = data.items.find(l => l.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const oldName = item.name;
    const newName = name !== undefined ? name.trim() : oldName;

    // Update thumbnail if provided
    if (thumbnailPath !== undefined) item.thumbnailPath = thumbnailPath;
    item.updatedAt = new Date().toISOString();

    // Rename folder and update description if name changed
    if (name !== undefined && newName !== oldName) {
      const oldFolderPath = path.join(getLocationsDir(), item.folderName);
      const newFolderName = buildEntityFolderName(newName, id);
      const newFolderPath = path.join(getLocationsDir(), newFolderName);

      // Rename the folder
      await fs.rename(oldFolderPath, newFolderPath);
      
      // Update the description.md header
      const descPath = path.join(newFolderPath, 'description.md');
      try {
        let desc = await fs.readFile(descPath, 'utf-8');
        desc = desc.replace(/^# .+$/m, `# ${newName}`);
        await fs.writeFile(descPath, desc);
      } catch (e) {
        console.warn('Could not update description header:', e.message);
      }

      item.folderName = newFolderName;
      item.name = newName;

      // Update thumbnail path if it exists
      if (item.thumbnailPath) {
        const filename = item.thumbnailPath.split('/').pop();
        item.thumbnailPath = `locations/${newFolderName}/images/${filename}`;
      }
      
      console.log(`  Renamed location: ${oldName} → ${newName}`);
    } else {
      item.name = newName;
    }

    await writeLocations(data);

    res.json(item);
  } catch (err) {
    console.error('Error updating location:', err);
    res.status(500).json({ error: 'Failed to update location' });
  }
});

// DELETE /api/locations/:id - Delete location
app.delete('/api/locations/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { deleteFolder } = req.query;

    const data = await readLocations();
    const itemIndex = data.items.findIndex(l => l.id === id);

    if (itemIndex === -1) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const item = data.items[itemIndex];

    // Optionally delete folder
    if (deleteFolder === 'true') {
      const folderPath = path.join(getLocationsDir(), item.folderName);
      await fs.rm(folderPath, { recursive: true, force: true });
      console.log(`  Deleted location folder: ${item.folderName}`);
    }

    data.items.splice(itemIndex, 1);
    await writeLocations(data);

    console.log(`  Deleted location: ${item.name}`);

    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting location:', err);
    res.status(500).json({ error: 'Failed to delete location' });
  }
});

// PUT /api/locations/:id/description - Save description.md
app.put('/api/locations/:id/description', async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    const data = await readLocations();
    const item = data.items.find(l => l.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const descPath = path.join(getLocationsDir(), item.folderName, 'description.md');
    await fs.writeFile(descPath, content);

    item.updatedAt = new Date().toISOString();
    await writeLocations(data);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving location description:', err);
    res.status(500).json({ error: 'Failed to save description' });
  }
});

// POST /api/locations/:id/upload/images - Upload images to location
app.post('/api/locations/:id/upload/images', async (req, res) => {
  try {
    const { id } = req.params;

    const data = await readLocations();
    const item = data.items.find(l => l.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const uploadDir = path.join(getLocationsDir(), item.folderName, 'images');
    await fs.mkdir(uploadDir, { recursive: true });

    req.uploadDir = uploadDir;
    req.uploadType = 'images';

    upload.array('files', 20)(req, res, async (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message });
      }

      const uploadedFiles = req.files.map(f => ({
        filename: f.filename,
        path: `locations/${item.folderName}/images/${f.filename}`,
        size: f.size
      }));

      console.log(`  Uploaded ${uploadedFiles.length} images to location ${item.name}`);

      // Auto-set thumbnail if not set
      if (!item.thumbnailPath && uploadedFiles.length > 0) {
        item.thumbnailPath = uploadedFiles[0].path;
        item.updatedAt = new Date().toISOString();
        await writeLocations(data);
        console.log(`  Auto-set thumbnail for ${item.name} to ${item.thumbnailPath}`);
      }

      res.json({
        success: true,
        files: uploadedFiles
      });
    });
  } catch (err) {
    console.error('Error preparing location upload:', err);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// DELETE /api/locations/:id/images - Delete an image from location
app.delete('/api/locations/:id/images', async (req, res) => {
  try {
    const { id } = req.params;
    const { imagePath } = req.body;

    if (!imagePath) {
      return res.status(400).json({ error: 'imagePath is required' });
    }

    const data = await readLocations();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Location not found' });
    }

    // Delete the actual file
    const fullPath = path.join(getProjectDir(), imagePath);
    try {
      await fs.unlink(fullPath);
      console.log(`  Deleted image: ${imagePath}`);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
      console.log(`  Image already deleted: ${imagePath}`);
    }

    // If this was the thumbnail, clear it
    if (item.thumbnailPath === imagePath) {
      item.thumbnailPath = null;
      item.updatedAt = new Date().toISOString();
      await writeLocations(data);
      console.log(`  Cleared thumbnail for ${item.name}`);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting location image:', err);
    res.status(500).json({ error: 'Failed to delete image' });
  }
});

// PUT /api/locations/:id/reorder-images - Reorder images within a location
app.put('/api/locations/:id/reorder-images', async (req, res) => {
  try {
    const { id } = req.params;
    const { filenames } = req.body;

    if (!Array.isArray(filenames)) {
      return res.status(400).json({ error: 'filenames must be an array' });
    }

    const data = await readLocations();
    const item = data.items.find(l => l.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Location not found' });
    }

    const imagesDir = path.join(getLocationsDir(), item.folderName, 'images');
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const existingFiles = await getFilesInDir(imagesDir, imageExtensions);

    const invalidFiles = filenames.filter(f => !existingFiles.includes(f));
    if (invalidFiles.length > 0) {
      return res.status(400).json({ error: `Invalid filenames: ${invalidFiles.join(', ')}` });
    }

    await saveFileOrder(imagesDir, filenames);
    console.log(`  Reordered images for location ${item.name}: ${filenames.length} files`);

    res.json({ success: true, filenames });
  } catch (err) {
    console.error('Error reordering location images:', err);
    res.status(500).json({ error: 'Failed to reorder images' });
  }
});

// ============ OBJECTS ENDPOINTS ============

// GET /api/objects - List all objects
app.get('/api/objects', async (req, res) => {
  try {
    const data = await readObjects();
    res.json(data);
  } catch (err) {
    console.error('Error reading objects:', err);
    res.status(500).json({ error: 'Failed to read objects data' });
  }
});

// PUT /api/objects/reorder - Reorder objects
app.put('/api/objects/reorder', async (req, res) => {
  try {
    const { ids } = req.body;
    if (!Array.isArray(ids)) {
      return res.status(400).json({ error: 'ids must be an array' });
    }

    const data = await readObjects();
    
    // Create a map for quick lookup
    const itemMap = new Map(data.items.map(item => [item.id, item]));
    
    // Reconstruct items array in new order
    const newItems = [];
    ids.forEach(id => {
      if (itemMap.has(id)) {
        newItems.push(itemMap.get(id));
        itemMap.delete(id);
      }
    });
    
    // Add any remaining items
    for (const item of itemMap.values()) {
      newItems.push(item);
    }
    
    data.items = newItems;
    await writeObjects(data);
    
    res.json({ success: true });
  } catch (err) {
    console.error('Error reordering objects:', err);
    res.status(500).json({ error: 'Failed to reorder objects' });
  }
});

// POST /api/objects - Create a new object
app.post('/api/objects', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const id = generateShortId();
    const folderName = buildEntityFolderName(name.trim(), id);
    const folderPath = path.join(getObjectsDir(), folderName);

    // Create folder structure
    await fs.mkdir(path.join(folderPath, 'images'), { recursive: true });

    // Create template description.md
    const descriptionContent = `# ${name}

## Description

[Describe the object, its purpose, and significance]

## Physical Details

[Size, material, color, texture, distinguishing features]

## Visual Notes

[Specific details for AI image generation - lighting, angles, style cues]
`;

    await fs.writeFile(path.join(folderPath, 'description.md'), descriptionContent);

    const newItem = {
      id,
      name: name.trim(),
      folderName,
      thumbnailPath: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    const data = await readObjects();
    data.items.push(newItem);
    await writeObjects(data);

    console.log(`  Created object: ${name}`);

    res.json(newItem);
  } catch (err) {
    console.error('Error creating object:', err);
    res.status(500).json({ error: 'Failed to create object' });
  }
});

// GET /api/objects/:id - Get object details with files
app.get('/api/objects/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const data = await readObjects();
    const item = data.items.find(o => o.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const objDir = path.join(getObjectsDir(), item.folderName);
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const images = await getOrderedFilesInDir(path.join(objDir, 'images'), imageExtensions);

    // Read description
    let description = '';
    try {
      description = await fs.readFile(path.join(objDir, 'description.md'), 'utf-8');
    } catch { }

    res.json({
      ...item,
      images: images.map(f => `objects/${item.folderName}/images/${f}`),
      description
    });
  } catch (err) {
    console.error('Error getting object:', err);
    res.status(500).json({ error: 'Failed to get object details' });
  }
});

// PUT /api/objects/:id - Update object (name, thumbnail)
app.put('/api/objects/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, thumbnailPath } = req.body;

    const data = await readObjects();
    const item = data.items.find(o => o.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const oldName = item.name;
    const newName = name !== undefined ? name.trim() : oldName;

    // Update thumbnail if provided
    if (thumbnailPath !== undefined) item.thumbnailPath = thumbnailPath;
    item.updatedAt = new Date().toISOString();

    // Rename folder and update description if name changed
    if (name !== undefined && newName !== oldName) {
      const oldFolderPath = path.join(getObjectsDir(), item.folderName);
      const newFolderName = buildEntityFolderName(newName, id);
      const newFolderPath = path.join(getObjectsDir(), newFolderName);

      // Rename the folder
      await fs.rename(oldFolderPath, newFolderPath);
      
      // Update the description.md header
      const descPath = path.join(newFolderPath, 'description.md');
      try {
        let desc = await fs.readFile(descPath, 'utf-8');
        desc = desc.replace(/^# .+$/m, `# ${newName}`);
        await fs.writeFile(descPath, desc);
      } catch (e) {
        console.warn('Could not update description header:', e.message);
      }

      item.folderName = newFolderName;
      item.name = newName;

      // Update thumbnail path if it exists
      if (item.thumbnailPath) {
        const filename = item.thumbnailPath.split('/').pop();
        item.thumbnailPath = `objects/${newFolderName}/images/${filename}`;
      }
      
      console.log(`  Renamed object: ${oldName} → ${newName}`);
    } else {
      item.name = newName;
    }

    await writeObjects(data);

    res.json(item);
  } catch (err) {
    console.error('Error updating object:', err);
    res.status(500).json({ error: 'Failed to update object' });
  }
});

// DELETE /api/objects/:id - Delete object
app.delete('/api/objects/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { deleteFolder } = req.query;

    const data = await readObjects();
    const itemIndex = data.items.findIndex(o => o.id === id);

    if (itemIndex === -1) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const item = data.items[itemIndex];

    // Optionally delete folder
    if (deleteFolder === 'true') {
      const folderPath = path.join(getObjectsDir(), item.folderName);
      await fs.rm(folderPath, { recursive: true, force: true });
      console.log(`  Deleted object folder: ${item.folderName}`);
    }

    data.items.splice(itemIndex, 1);
    await writeObjects(data);

    console.log(`  Deleted object: ${item.name}`);

    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting object:', err);
    res.status(500).json({ error: 'Failed to delete object' });
  }
});

// PUT /api/objects/:id/description - Save description.md
app.put('/api/objects/:id/description', async (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;

    const data = await readObjects();
    const item = data.items.find(o => o.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const descPath = path.join(getObjectsDir(), item.folderName, 'description.md');
    await fs.writeFile(descPath, content);

    item.updatedAt = new Date().toISOString();
    await writeObjects(data);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving object description:', err);
    res.status(500).json({ error: 'Failed to save description' });
  }
});

// POST /api/objects/:id/upload/images - Upload images to object
app.post('/api/objects/:id/upload/images', async (req, res) => {
  try {
    const { id } = req.params;

    const data = await readObjects();
    const item = data.items.find(o => o.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const uploadDir = path.join(getObjectsDir(), item.folderName, 'images');
    await fs.mkdir(uploadDir, { recursive: true });

    req.uploadDir = uploadDir;
    req.uploadType = 'images';

    upload.array('files', 20)(req, res, async (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message });
      }

      const uploadedFiles = req.files.map(f => ({
        filename: f.filename,
        path: `objects/${item.folderName}/images/${f.filename}`,
        size: f.size
      }));

      console.log(`  Uploaded ${uploadedFiles.length} images to object ${item.name}`);

      // Auto-set thumbnail if not set
      if (!item.thumbnailPath && uploadedFiles.length > 0) {
        item.thumbnailPath = uploadedFiles[0].path;
        item.updatedAt = new Date().toISOString();
        await writeObjects(data);
        console.log(`  Auto-set thumbnail for ${item.name} to ${item.thumbnailPath}`);
      }

      res.json({
        success: true,
        files: uploadedFiles
      });
    });
  } catch (err) {
    console.error('Error preparing object upload:', err);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// DELETE /api/objects/:id/images - Delete an image from object
app.delete('/api/objects/:id/images', async (req, res) => {
  try {
    const { id } = req.params;
    const { imagePath } = req.body;

    if (!imagePath) {
      return res.status(400).json({ error: 'imagePath is required' });
    }

    const data = await readObjects();
    const item = data.items.find(c => c.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Object not found' });
    }

    // Delete the actual file
    const fullPath = path.join(getProjectDir(), imagePath);
    try {
      await fs.unlink(fullPath);
      console.log(`  Deleted image: ${imagePath}`);
    } catch (err) {
      if (err.code !== 'ENOENT') {
        throw err;
      }
      console.log(`  Image already deleted: ${imagePath}`);
    }

    // If this was the thumbnail, clear it
    if (item.thumbnailPath === imagePath) {
      item.thumbnailPath = null;
      item.updatedAt = new Date().toISOString();
      await writeObjects(data);
      console.log(`  Cleared thumbnail for ${item.name}`);
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting object image:', err);
    res.status(500).json({ error: 'Failed to delete image' });
  }
});

// PUT /api/objects/:id/reorder-images - Reorder images within an object
app.put('/api/objects/:id/reorder-images', async (req, res) => {
  try {
    const { id } = req.params;
    const { filenames } = req.body;

    if (!Array.isArray(filenames)) {
      return res.status(400).json({ error: 'filenames must be an array' });
    }

    const data = await readObjects();
    const item = data.items.find(o => o.id === id);

    if (!item) {
      return res.status(404).json({ error: 'Object not found' });
    }

    const imagesDir = path.join(getObjectsDir(), item.folderName, 'images');
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const existingFiles = await getFilesInDir(imagesDir, imageExtensions);

    const invalidFiles = filenames.filter(f => !existingFiles.includes(f));
    if (invalidFiles.length > 0) {
      return res.status(400).json({ error: `Invalid filenames: ${invalidFiles.join(', ')}` });
    }

    await saveFileOrder(imagesDir, filenames);
    console.log(`  Reordered images for object ${item.name}: ${filenames.length} files`);

    res.json({ success: true, filenames });
  } catch (err) {
    console.error('Error reordering object images:', err);
    res.status(500).json({ error: 'Failed to reorder images' });
  }
});

// Start server
initializeData().then(async () => {
  // await initializeWatchers(); // Watchers not implemented, using upload logic instead
  app.listen(PORT, SERVER_HOST, () => {
    console.log(`\n  Storyboard Tool`);
    console.log(`  ─────────────────────────────`);
    console.log(`  Running at: http://${SERVER_HOST}:${PORT}`);
    console.log(`  Active project: ${activeProject}`);
    console.log(`  Projects dir: ${PROJECTS_DIR}`);
    console.log(`  Agent LAN mode: ${AGENT_LAN_MODE ? 'enabled' : 'disabled'}`);
    console.log(`  Press Ctrl+C to stop\n`);
  });
});
