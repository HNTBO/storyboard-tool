---
tags: [learning, file-handling, nodejs]
created: 2024-12-15
description: Auto-thumbnail when first image is added to a shot
---

# Auto-Thumbnail File Watcher

## What It Does

When the first image is added to a shot's `images/` folder, it automatically becomes the thumbnail for that shot. No manual selection needed.

## How It Works

### Node.js File Watching

The server uses Node.js's built-in `fs.watch()` to monitor each shot folder:

```javascript
const watcher = fs.watch(shotPath, { recursive: true }, (eventType, filename) => {
  if (filename && filename.startsWith('images/')) {
    // Delay to ensure file is fully written
    setTimeout(() => checkAndSetAutoThumbnail(folderName), 500);
  }
});
```

### Key Implementation Details

1. **Recursive watching**: Monitors the entire shot folder, including subdirectories
2. **500ms delay**: Ensures files are fully written before checking (especially important for large images)
3. **First-image-only logic**: Only auto-promotes if the card has no existing thumbnail

### Auto-Promotion Logic

```javascript
async function checkAndSetAutoThumbnail(folderName) {
  // Find the card
  const card = storyboardData.cards.find(c => c.folderName === folderName);

  // Skip if thumbnail already set
  if (card.thumbnailPath) return;

  // Get images in folder
  const imagesPath = path.join(SHOTS_DIR, folderName, 'images');
  const images = await fs.readdir(imagesPath);

  // Filter valid image extensions
  const validImages = images.filter(f =>
    ['.png', '.jpg', '.jpeg', '.webp', '.gif'].includes(path.extname(f).toLowerCase())
  );

  // Set first image as thumbnail
  if (validImages.length > 0) {
    card.thumbnailPath = `shots/${folderName}/images/${validImages[0]}`;
    await saveStoryboardData();
  }
}
```

### Watcher Lifecycle

- **`watchShotFolder(folderName)`**: Starts watching a shot folder
- **`unwatchShotFolder(folderName)`**: Stops watching (important for Windows - see windows-file-locking-fix.md)
- **`updateFolderWatcher(oldName, newName)`**: Updates watcher when folder is renamed

### Storage

Watchers are stored in a Map for easy management:

```javascript
const folderWatchers = new Map(); // folderName -> watcher
```

## Why This Matters

For a storyboarding workflow, you often add a single reference image to start. Auto-thumbnail means:
- Less clicks to set up a new shot
- Visual feedback appears immediately on the grid
- Still allows manual override via double-click on detail page
