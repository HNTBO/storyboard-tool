---
tags: [learning, windows, nodejs, file-handling]
created: 2024-12-15
description: Fixing EPERM errors when renaming watched folders on Windows
---

# Windows File Locking Fix

## The Problem

After adding file watchers (for auto-thumbnail), folder renaming broke on Windows with this error:

```
EPERM: operation not permitted, rename 'shots/014_Jumping_Wolf_64a21cef' -> 'shots/008_Jumping_Wolf_64a21cef'
```

## Root Cause

On Windows, `fs.watch()` holds an open handle to the directory it's watching. Unlike Linux/macOS, Windows won't let you rename a folder while something has it open.

The sequence was:
1. Watcher is watching `shots/014_Jumping_Wolf_64a21cef`
2. User drags card to new position
3. Code tries to rename folder to `shots/008_Jumping_Wolf_64a21cef`
4. **FAIL**: Windows says "nope, folder is in use"

## The Solution

Close the watcher **before** renaming, then re-open it **after**:

```javascript
// In the title update endpoint
app.put('/api/shots/:id/title', async (req, res) => {
  // ... validation ...

  if (expectedFolderName !== card.folderName) {
    // CRITICAL: Close watcher BEFORE rename on Windows
    unwatchShotFolder(card.folderName);

    try {
      await fs.rename(oldPath, newPath);

      // Update paths in the card...
      card.folderName = expectedFolderName;

      // Re-watch the new folder
      watchShotFolder(expectedFolderName);
    } catch (err) {
      // If rename fails, re-watch the old folder
      watchShotFolder(card.folderName);
      throw err;
    }
  }
});
```

## Key Functions

```javascript
// Store watchers in a Map
const folderWatchers = new Map();

function unwatchShotFolder(folderName) {
  const watcher = folderWatchers.get(folderName);
  if (watcher) {
    watcher.close();  // Release the file handle
    folderWatchers.delete(folderName);
  }
}

function watchShotFolder(folderName) {
  const shotPath = path.join(SHOTS_DIR, folderName);
  const watcher = fs.watch(shotPath, { recursive: true }, callback);
  folderWatchers.set(folderName, watcher);
}
```

## Important Takeaway

When using file watchers on Windows:
- Always close watchers before moving/renaming watched directories
- Keep watchers in a Map for easy lookup and cleanup
- Handle errors gracefully (re-watch old path if rename fails)

This is a Windows-specific behavior. The same code works fine on Linux/macOS without closing the watcher first, but doing it this way makes the code cross-platform compatible.
