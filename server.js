const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
const PORT = process.env.PORT || 3000;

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

function getStoryboardFile() {
  return path.join(getProjectDir(), 'storyboard-data.json');
}

function getSharesFile() {
  return path.join(getProjectDir(), 'shares.json');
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

// Write shares for current project
async function writeShares(data) {
  await fs.writeFile(getSharesFile(), JSON.stringify(data, null, 2));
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

// ============ READ-ONLY SHARE ROUTE ============

// Serve read-only view for share links
app.get('/share/:token', async (req, res) => {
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

  // Serve the main page with a flag indicating read-only mode
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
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
    res.json(JSON.parse(data));
  } catch (err) {
    console.error('Error reading shared storyboard:', err);
    res.status(500).json({ error: 'Failed to load storyboard' });
  }
});

// Read-only shot details for share views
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
    const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : id);
    const shotDir = path.join(shotsDir, folderName);

    // Get files
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const videoExtensions = ['.mp4', '.webm', '.mov'];

    const images = await getFilesInDir(path.join(shotDir, 'images'), imageExtensions);
    const videos = await getFilesInDir(path.join(shotDir, 'videos'), videoExtensions);

    // Read prompts and notes
    let prompts = '';
    let notes = '';

    try {
      prompts = await fs.readFile(path.join(shotDir, 'prompts.md'), 'utf-8');
    } catch { }

    try {
      notes = await fs.readFile(path.join(shotDir, 'notes.md'), 'utf-8');
    } catch { }

    res.json({
      ...card,
      folderName,
      images: images.map(f => `shots/${folderName}/images/${f}`),
      videos: videos.map(f => `shots/${folderName}/videos/${f}`),
      prompts,
      notes
    });
  } catch (err) {
    console.error('Error getting shared shot:', err);
    res.status(500).json({ error: 'Failed to get shot details' });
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

app.use(express.static(path.join(__dirname, 'public')));

// Dynamic shots static serving (re-evaluated per request)
app.use('/shots', (req, res, next) => {
  express.static(getShotsDir())(req, res, next);
});

// Multer storage configuration for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    // Will be set dynamically per request
    cb(null, req.uploadDir);
  },
  filename: (req, file, cb) => {
    // Keep original filename
    cb(null, file.originalname);
  }
});

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    const imageExts = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const videoExts = ['.mp4', '.webm', '.mov'];
    const ext = path.extname(file.originalname).toLowerCase();

    if (req.uploadType === 'images' && imageExts.includes(ext)) {
      cb(null, true);
    } else if (req.uploadType === 'videos' && videoExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Invalid file type: ${ext}`), false);
    }
  }
});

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

// Initialize project directory and storyboard file
async function initializeData() {
  try {
    // Ensure projects directory exists
    await fs.mkdir(PROJECTS_DIR, { recursive: true });

    // Cleanup any orphaned sync folders from previous crashes
    await cleanupOrphanedSyncFolders();

    // Ensure active project directory and shots folder exist
    await fs.mkdir(getShotsDir(), { recursive: true });

    try {
      await fs.access(getStoryboardFile());
    } catch {
      await fs.writeFile(getStoryboardFile(), JSON.stringify(DEFAULT_STORYBOARD, null, 2));
      console.log(`Created default storyboard-data.json for project: ${activeProject}`);
    }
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
  return JSON.parse(data);
}

// Helper: Write storyboard data
async function writeStoryboard(data) {
  await fs.writeFile(getStoryboardFile(), JSON.stringify(data, null, 2));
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

/**
 * Synchronize shot folders and thumbnail paths with current storyboard data.
 * This ensures that if folders were renamed on disk (e.g. via reorder), 
 * the storyboard data (especially from a restored snapshot) points to the correct paths.
 */
let isSyncing = false;
async function syncFoldersWithStoryboard(storyboardData) {
  if (isSyncing) {
    console.log('[Sync] Synchronization already in progress, skipping concurrent call.');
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
      const expectedName = buildFolderName(card.gridPosition, card.title, card.id);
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
        card.folderName = expectedName; // Prepare it anyway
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
        watchShotFolder(r.oldName);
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
        watchShotFolder(r.finalName);
        r.card.folderName = r.finalName;
      } catch (err) {
        console.error(`  [Sync] Phase 2 failed for ${r.tempName}: ${err.message}`);
        // Try to recover by moving back to old name if possible
        try {
          await fs.rename(path.join(shotsDir, r.tempName), path.join(shotsDir, r.oldName));
          watchShotFolder(r.oldName);
          r.card.folderName = r.oldName;
        } catch {
          // Stuck in temp name
          r.card.folderName = r.tempName;
        }
      }
    }

    // 6. Update all thumbnail paths for all cards
    for (const card of storyboardData.cards) {
      if (card.thumbnailPath && card.folderName) {
        // Robust replacement: shots/OLD_FOLDER/images/FILE -> shots/NEW_FOLDER/images/FILE
        // We look for the pattern "shots/[anything]/images/"
        const match = card.thumbnailPath.match(/shots\/[^/]+\/images\/(.+)$/);
        if (match) {
          const fileName = match[1];
          card.thumbnailPath = `shots/${card.folderName}/images/${fileName}`;
        } else {
          // Fallback for non-standard paths
          const parts = card.thumbnailPath.split('/');
          const fileName = parts[parts.length - 1];
          card.thumbnailPath = `shots/${card.folderName}/images/${fileName}`;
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

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
const watchedFolders = new Map(); // Track active watchers

// Check if a shot needs auto-thumbnail and set it
async function checkAndSetAutoThumbnail(shotId, folderName) {
  try {
    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === shotId);

    if (!card) return;

    // Only auto-set if no thumbnail exists
    if (card.thumbnailPath) return;

    const imagesDir = path.join(getShotsDir(), folderName, 'images');
    const images = await getFilesInDir(imagesDir, IMAGE_EXTENSIONS);

    if (images.length > 0) {
      // Sort by name to get consistent "first" image
      images.sort();
      const firstImage = images[0];
      const thumbnailPath = `shots/${folderName}/images/${firstImage}`;

      card.thumbnailPath = thumbnailPath;
      card.updatedAt = new Date().toISOString();
      await writeStoryboard(storyboard);

      console.log(`  Auto-thumbnail: ${card.title} → ${firstImage}`);
    }
  } catch (err) {
    console.error('Error in auto-thumbnail:', err.message);
  }
}

// Watch a shot's images folder for new files
function watchShotFolder(folderName) {
  const imagesDir = path.join(getShotsDir(), folderName, 'images');
  const shotId = folderName.slice(-8); // Extract ID from folder name

  // Don't duplicate watchers
  if (watchedFolders.has(folderName)) return;

  try {
    // Ensure directory exists before watching
    if (!fsSync.existsSync(imagesDir)) {
      fsSync.mkdirSync(imagesDir, { recursive: true });
    }

    const watcher = fsSync.watch(imagesDir, { persistent: false }, async (eventType, filename) => {
      try {
        if (eventType === 'rename' && filename) {
          const ext = path.extname(filename).toLowerCase();
          if (IMAGE_EXTENSIONS.includes(ext)) {
            // Small delay to ensure file is fully written
            setTimeout(() => checkAndSetAutoThumbnail(shotId, folderName), 500);
          }
        }
      } catch (err) {
        console.error(`  [Watcher] Callback error for ${folderName}: ${err.message}`);
      }
    });

    watcher.on('error', (err) => {
      console.error(`  [Watcher] Runtime error for ${folderName}: ${err.message}`);
      unwatchShotFolder(folderName);
    });

    watchedFolders.set(folderName, watcher);
  } catch (err) {
    console.error(`  [Watcher] Failed to watch ${folderName}: ${err.message}`);
  }
}

// Stop watching a folder (used when folder is renamed)
function unwatchShotFolder(folderName) {
  const watcher = watchedFolders.get(folderName);
  if (watcher) {
    watcher.close();
    watchedFolders.delete(folderName);
  }
}

// Update watcher when folder is renamed
function updateFolderWatcher(oldFolderName, newFolderName) {
  unwatchShotFolder(oldFolderName);
  watchShotFolder(newFolderName);
}

// Initialize watchers for all existing shots
async function initializeWatchers() {
  try {
    const storyboard = await readStoryboard();

    for (const card of storyboard.cards) {
      if (card.folderName) {
        watchShotFolder(card.folderName);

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
      .filter(e => e.isDirectory())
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
    const { name } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Project name is required' });
    }

    const projectName = name.trim();
    const projectDir = path.join(PROJECTS_DIR, projectName);

    // Check if already exists
    try {
      await fs.access(projectDir);
      return res.status(400).json({ error: 'Project already exists' });
    } catch {
      // Good - doesn't exist yet
    }

    // Create project structure
    await fs.mkdir(path.join(projectDir, 'shots'), { recursive: true });
    await fs.writeFile(
      path.join(projectDir, 'storyboard-data.json'),
      JSON.stringify(DEFAULT_STORYBOARD, null, 2)
    );

    res.json({ success: true, name: projectName });
  } catch (err) {
    console.error('Error creating project:', err);
    res.status(500).json({ error: 'Failed to create project' });
  }
});

// PUT /api/projects/active - Switch to a different project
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

    // Initialize watchers for new project
    await initializeWatchers();

    console.log(`  Switched to project: ${activeProject}`);

    res.json({ success: true, active: activeProject });
  } catch (err) {
    console.error('Error switching project:', err);
    res.status(500).json({ error: 'Failed to switch project' });
  }
});

// ============ SHARE MANAGEMENT ============

// GET /api/shares - List all share links for current project
app.get('/api/shares', async (req, res) => {
  try {
    const shares = await readShares();
    res.json(shares.shares);
  } catch (err) {
    console.error('Error listing shares:', err);
    res.status(500).json({ error: 'Failed to list shares' });
  }
});

// POST /api/shares - Create a new share link
app.post('/api/shares', async (req, res) => {
  try {
    const { name, expiresInDays } = req.body;

    const token = generateShareToken();
    const share = {
      token,
      name: name || `Share ${new Date().toLocaleDateString()}`,
      createdAt: new Date().toISOString(),
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString() : null
    };

    const shares = await readShares();
    shares.shares.push(share);
    await writeShares(shares);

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
    const shares = await readShares();

    const index = shares.shares.findIndex(s => s.token === token);
    if (index === -1) {
      return res.status(404).json({ error: 'Share link not found' });
    }

    shares.shares.splice(index, 1);
    await writeShares(shares);

    console.log(`  Revoked share link: ${token}`);

    res.json({ success: true });
  } catch (err) {
    console.error('Error revoking share:', err);
    res.status(500).json({ error: 'Failed to revoke share link' });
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
    res.json(data);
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

    // Rename folders if positions/titles changed
    await syncFoldersWithStoryboard(data);

    await writeStoryboard(data);
    res.json({ success: true, cards: data.cards });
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
    const usedPositions = storyboard.cards.map(c => c.gridPosition);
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

    // Create folder structure
    await fs.mkdir(path.join(folderPath, 'images'), { recursive: true });
    await fs.mkdir(path.join(folderPath, 'videos'), { recursive: true });

    // Create template prompts.md
    const promptsContent = `# ${title}

## Image Prompt

[Describe the visual for static image generation]

## Video Prompt

[Describe motion, camera movement, and action for video generation]

## Style Keywords

gothic horror, dark oil painting, monochrome chiaroscuro, haunting realism, cathedral lighting, ruined divinity, mist and decay, sacred gloom, dramatic brush texture, black-and-white cinematic composition, painterly realism

## Prompt History

- v1: [initial prompt]
`;

    // Create template notes.md
    const notesContent = `# ${title} - Notes

## Concept

[What is this shot about? What moment in the song?]

## Lyrics Reference

[Relevant lyrics from the song]

## Artist Intentions

[Visual ideas from Charles for this moment]

## Process Notes

[Document iterations, decisions, and learnings]
`;

    await fs.writeFile(path.join(folderPath, 'prompts.md'), promptsContent);
    await fs.writeFile(path.join(folderPath, 'notes.md'), notesContent);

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
    watchShotFolder(folderName);

    res.json(newCard);
  } catch (err) {
    console.error('Error creating shot:', err);
    res.status(500).json({ error: 'Failed to create shot' });
  }
});

// GET /api/shots/:id - Get shot details with file listings
app.get('/api/shots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const storyboard = await readStoryboard();
    const card = storyboard.cards.find(c => c.id === id);

    if (!card) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    // Use folderName if available, fall back to legacy folderPath for old data
    const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : id);
    const shotDir = path.join(getShotsDir(), folderName);

    // Get files
    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const videoExtensions = ['.mp4', '.webm', '.mov'];

    const images = await getFilesInDir(path.join(shotDir, 'images'), imageExtensions);
    const videos = await getFilesInDir(path.join(shotDir, 'videos'), videoExtensions);

    // Read prompts and notes
    let prompts = '';
    let notes = '';

    try {
      prompts = await fs.readFile(path.join(shotDir, 'prompts.md'), 'utf-8');
    } catch { }

    try {
      notes = await fs.readFile(path.join(shotDir, 'notes.md'), 'utf-8');
    } catch { }

    res.json({
      ...card,
      folderName: folderName,
      images: images.map(f => `shots/${folderName}/images/${f}`),
      videos: videos.map(f => `shots/${folderName}/videos/${f}`),
      prompts,
      notes
    });
  } catch (err) {
    console.error('Error getting shot:', err);
    res.status(500).json({ error: 'Failed to get shot details' });
  }
});

// Helper: Get folder path for a card (handles legacy data)
function getFolderPath(card) {
  const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : card.id);
  return path.join(getShotsDir(), folderName);
}

// PUT /api/shots/:id/prompts - Update prompts.md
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
    await fs.writeFile(path.join(shotDir, 'prompts.md'), content);

    card.updatedAt = new Date().toISOString();
    await writeStoryboard(storyboard);

    res.json({ success: true });
  } catch (err) {
    console.error('Error saving prompts:', err);
    res.status(500).json({ error: 'Failed to save prompts' });
  }
});

// PUT /api/shots/:id/notes - Update notes.md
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
        if (card.thumbnailPath) {
          card.thumbnailPath = card.thumbnailPath.replace(`shots/${oldFolderName}`, `shots/${newFolderName}`);
        }

        card.folderName = newFolderName;

        // Start watching the new folder path
        watchShotFolder(newFolderName);
      } catch (err) {
        // Re-watch the old folder if rename failed
        watchShotFolder(oldFolderName);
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
    card.updatedAt = new Date().toISOString();
    await writeStoryboard(storyboard);

    res.json({ success: true });
  } catch (err) {
    console.error('Error setting thumbnail:', err);
    res.status(500).json({ error: 'Failed to set thumbnail' });
  }
});

// DELETE /api/shots/:id - Delete a shot
app.delete('/api/shots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { deleteFolder } = req.query;

    const storyboard = await readStoryboard();
    const cardIndex = storyboard.cards.findIndex(c => c.id === id);

    if (cardIndex === -1) {
      return res.status(404).json({ error: 'Shot not found' });
    }

    const card = storyboard.cards[cardIndex];
    const shotDir = getFolderPath(card);

    // Remove from storyboard
    storyboard.cards.splice(cardIndex, 1);
    await writeStoryboard(storyboard);

    // Optionally delete folder
    if (deleteFolder === 'true') {
      await fs.rm(shotDir, { recursive: true, force: true });
    }

    res.json({ success: true });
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
    const folderName = card.folderName || (card.folderPath ? card.folderPath.replace('shots/', '') : id);

    const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
    const images = await getFilesInDir(path.join(shotDir, 'images'), imageExtensions);

    res.json(images.map(f => `shots/${folderName}/images/${f}`));
  } catch (err) {
    console.error('Error getting thumbnail candidates:', err);
    res.status(500).json({ error: 'Failed to get thumbnail candidates' });
  }
});

// POST /api/shots/:id/upload/:type - Upload files (images or videos) to a shot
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
    const uploadDir = path.join(shotDir, type);

    // Ensure directory exists
    await fs.mkdir(uploadDir, { recursive: true });

    // Set upload parameters for multer
    req.uploadDir = uploadDir;
    req.uploadType = type;

    // Process upload
    upload.array('files', 20)(req, res, async (err) => {
      if (err) {
        console.error('Upload error:', err);
        return res.status(400).json({ error: err.message });
      }

      const uploadedFiles = req.files.map(f => ({
        filename: f.filename,
        path: `shots/${card.folderName}/${type}/${f.filename}`,
        size: f.size
      }));

      console.log(`  Uploaded ${uploadedFiles.length} ${type} to ${card.title}`);

      res.json({
        success: true,
        files: uploadedFiles
      });
    });
  } catch (err) {
    console.error('Error preparing upload:', err);
    res.status(500).json({ error: 'Failed to upload files' });
  }
});

// Start server
initializeData().then(async () => {
  await initializeWatchers();
  app.listen(PORT, () => {
    console.log(`\n  Storyboard Tool`);
    console.log(`  ─────────────────────────────`);
    console.log(`  Running at: http://localhost:${PORT}`);
    console.log(`  Active project: ${activeProject}`);
    console.log(`  Projects dir: ${PROJECTS_DIR}`);
    console.log(`  Press Ctrl+C to stop\n`);
  });
});
