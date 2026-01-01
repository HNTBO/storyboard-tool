const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');
const crypto = require('crypto');
const multer = require('multer');

const app = express();
const PORT = 3000;

// Paths
const DATA_DIR = path.join(__dirname, 'data');
const SHOTS_DIR = path.join(__dirname, 'shots');
const STORYBOARD_FILE = path.join(DATA_DIR, 'storyboard-data.json');

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/shots', express.static(SHOTS_DIR));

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

// Initialize data directory and storyboard file
async function initializeData() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.mkdir(SHOTS_DIR, { recursive: true });

    try {
      await fs.access(STORYBOARD_FILE);
    } catch {
      await fs.writeFile(STORYBOARD_FILE, JSON.stringify(DEFAULT_STORYBOARD, null, 2));
      console.log('Created default storyboard-data.json');
    }
  } catch (err) {
    console.error('Error initializing data:', err);
  }
}

// Helper: Read storyboard data
async function readStoryboard() {
  const data = await fs.readFile(STORYBOARD_FILE, 'utf-8');
  return JSON.parse(data);
}

// Helper: Write storyboard data
async function writeStoryboard(data) {
  await fs.writeFile(STORYBOARD_FILE, JSON.stringify(data, null, 2));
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

    const imagesDir = path.join(SHOTS_DIR, folderName, 'images');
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
  const imagesDir = path.join(SHOTS_DIR, folderName, 'images');
  const shotId = folderName.slice(-8); // Extract ID from folder name

  // Don't duplicate watchers
  if (watchedFolders.has(folderName)) return;

  try {
    // Ensure directory exists before watching
    if (!fsSync.existsSync(imagesDir)) return;

    const watcher = fsSync.watch(imagesDir, { persistent: false }, async (eventType, filename) => {
      if (eventType === 'rename' && filename) {
        const ext = path.extname(filename).toLowerCase();
        if (IMAGE_EXTENSIONS.includes(ext)) {
          // Small delay to ensure file is fully written
          setTimeout(() => checkAndSetAutoThumbnail(shotId, folderName), 500);
        }
      }
    });

    watchedFolders.set(folderName, watcher);
  } catch (err) {
    // Silently fail if can't watch (folder might not exist yet)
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

    // Rename folders if positions changed
    for (const card of data.cards) {
      if (!card.folderName) continue; // Skip legacy cards without folderName

      const expectedFolderName = buildFolderName(card.gridPosition, card.title, card.id);

      if (card.folderName !== expectedFolderName) {
        const oldPath = path.join(SHOTS_DIR, card.folderName);
        const newPath = path.join(SHOTS_DIR, expectedFolderName);

        console.log(`  Renaming: ${card.folderName} → ${expectedFolderName}`);

        try {
          // Close watcher BEFORE rename to release file handle on Windows
          unwatchShotFolder(card.folderName);

          await fs.rename(oldPath, newPath);

          // Update thumbnail path if it exists
          if (card.thumbnailPath) {
            card.thumbnailPath = card.thumbnailPath.replace(
              `shots/${card.folderName}`,
              `shots/${expectedFolderName}`
            );
          }

          card.folderName = expectedFolderName;

          // Start watching the new folder path
          watchShotFolder(expectedFolderName);

          console.log(`  ✓ Renamed successfully`);
        } catch (err) {
          // Re-watch the old folder if rename failed
          watchShotFolder(card.folderName);
          console.error(`  ✗ Rename failed: ${err.message}`);
        }
      }
    }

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
    const folderPath = path.join(SHOTS_DIR, folderName);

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
    const shotDir = path.join(SHOTS_DIR, folderName);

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
    } catch {}

    try {
      notes = await fs.readFile(path.join(shotDir, 'notes.md'), 'utf-8');
    } catch {}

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
  return path.join(SHOTS_DIR, folderName);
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
    const oldShotDir = path.join(SHOTS_DIR, oldFolderName);

    // Build new folder name with same ID but updated title
    const newFolderName = buildFolderName(card.gridPosition, newTitle, id);
    const newShotDir = path.join(SHOTS_DIR, newFolderName);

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
    console.log(`\n  Castlevania Storyboard Tool`);
    console.log(`  ─────────────────────────────`);
    console.log(`  Running at: http://localhost:${PORT}`);
    console.log(`  Press Ctrl+C to stop\n`);
  });
});
