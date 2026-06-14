# Folder Naming System

This document explains the shot folder naming convention, synchronization logic, and known edge cases. **Read this before modifying any code related to folder renaming, reordering, or the sync system.**

## Folder Naming Convention

Shot folders follow this pattern:
```
{position}_{title_slug}_{id}
```

Example: `017_Castle_Drone_8533361f`

| Component | Description | Example |
|-----------|-------------|---------|
| `position` | 3-digit zero-padded grid position | `017` |
| `title_slug` | Title with spaces → underscores, special chars removed | `Castle_Drone` |
| `id` | 8-character hex ID (immutable, unique per shot) | `8533361f` |

**Key function:** `buildFolderName(position, title, id)` in `server.js`

Benched shots are kept in `storyboard-data.json` with `placement: "bench"` and a separate `benchPosition`. While a shot is on the bench, folder sync uses position `000` for its folder prefix so it stays outside the numbered edit sequence but can still be matched by the immutable 8-character ID suffix.

## Data Flow

The `folderName` field exists in multiple places that must stay synchronized:

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│   Frontend      │     │   Backend JSON  │     │   Disk Folders  │
│   storyboardData│ ←→  │   storyboard-   │ ←→  │   shots/        │
│   .cards[].     │     │   data.json     │     │   {folderName}/ │
│   folderName    │     │                 │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

**Source of truth:** The disk folder (identified by its 8-char ID suffix) is the ultimate source of truth. The JSON and frontend should reflect what's on disk.

## Operations That Modify Folders

### 1. Title Rename (`PUT /api/shots/:id/title`)

**Flow:**
1. Read storyboard JSON
2. Calculate new folder name from new title
3. `unwatchShotFolder(oldName)` - stop file watcher
4. `fs.rename()` - rename folder on disk
5. Update `card.folderName` and `card.thumbnailPath` in memory
6. `watchShotFolder(newName)` - restart file watcher
7. `writeStoryboard()` - save to JSON
8. Return `{ folderName }` to frontend

**Frontend responsibility:** Update local `storyboardData.cards[i].folderName` from response.

### 2. Grid Reorder (`PUT /api/storyboard`)

**Flow:**
1. Frontend sends entire storyboard data (potentially stale!)
2. `syncFoldersWithStoryboard(data)` runs:
   - Reads actual folders from disk
   - Compares expected names (from data) vs actual names (on disk)
   - Renames folders to match expected names (2-phase: old→temp, temp→final)
   - Updates `card.folderName` in the data object
3. `writeStoryboard(data)` - save to JSON

### 3. Snapshot Restore (`POST /api/snapshots/:id/restore`)

Same as reorder - calls `syncFoldersWithStoryboard()` then writes.

## The Sync System

### Purpose
`syncFoldersWithStoryboard(storyboardData)` ensures folder names on disk match what the storyboard data expects (based on `gridPosition` and `title`).

### Two-Phase Rename
To handle position swaps (e.g., shot 1 ↔ shot 2), renames go through temp names:
```
Phase 1: 001_A_xxx → _sync_temp_xxx_timestamp
         002_B_yyy → _sync_temp_yyy_timestamp
Phase 2: _sync_temp_xxx_timestamp → 002_A_xxx
         _sync_temp_yyy_timestamp → 001_B_yyy
```

### The `isSyncing` Flag
Prevents concurrent full syncs (which could cause folder conflicts). When a sync is already running, subsequent calls use `updateFolderNamesFromDisk()` instead - a lightweight update that reads folder names from disk without performing renames.

### Conflict Resolution
If a target folder already exists during Phase 2, it's moved to a `_conflict_` backup:
```
027_Shot_abc12345_conflict_1768377032466
```

## Race Conditions (Fixed)

### Problem: Stale Frontend Data
1. User renames shot title
2. Backend renames folder, updates JSON
3. Before frontend receives response, user triggers another action (e.g., status change)
4. Frontend sends stale `folderName` to backend
5. If sync is skipped, stale data overwrites correct data

### Solution: `updateFolderNamesFromDisk()`
Even when full sync is skipped, this function reads actual folder names from disk and updates the storyboard data before writing. This ensures `folderName` always matches disk reality.

## File Watchers

Each shot folder has watchers on its `images/` subdirectories (versioned and legacy):
- Watches for new images
- Triggers `checkAndSetAutoThumbnail()` to auto-set thumbnail if none exists
- Watchers are stopped before folder renames and restarted after

**Key functions:**
- `watchShotFolder(folderName)` - start watching
- `unwatchShotFolder(folderName)` - stop watching
- `updateFolderWatcher(oldName, newName)` - convenience wrapper

## Debugging Checklist

When folder/rename issues occur:

1. **Check JSON vs Disk consistency:**
   ```javascript
   // In Node.js console or script
   const data = require('./storyboard-data.json');
   const folders = fs.readdirSync('./shots');

   // Find mismatches
   data.cards.forEach(c => {
     if (!folders.includes(c.folderName)) {
       console.log('MISSING:', c.folderName, 'for', c.title);
     }
   });
   folders.forEach(f => {
     if (!data.cards.find(c => c.folderName === f)) {
       console.log('ORPHAN:', f);
     }
   });
   ```

2. **Check if folder ID matches card ID:**
   - Folder: `017_Castle_Drone_8533361f` → ID is `8533361f`
   - Card in JSON should have `id: "8533361f"`

3. **Check thumbnailPath consistency:**
   - `thumbnailPath` should start with `shots/{folderName}/`
   - If `folderName` changed but `thumbnailPath` didn't, there's a bug

4. **Look for conflict folders:**
   - Folders ending in `_conflict_timestamp` indicate sync collisions
   - Usually safe to delete after verifying contents

## Code Locations

| Function | Location | Purpose |
|----------|----------|---------|
| `buildFolderName()` | server.js:734 | Generate folder name from components |
| `extractIdFromFolder()` | server.js:741 | Get 8-char ID from folder name |
| `syncFoldersWithStoryboard()` | server.js:1095 | Full folder sync with renames |
| `updateFolderNamesFromDisk()` | server.js:1049 | Quick folderName update from disk |
| `PUT /api/shots/:id/title` | server.js:2446 | Title rename endpoint |
| `PUT /api/storyboard` | server.js:1877 | Full storyboard save with sync |
| `watchShotFolder()` | server.js:1330 | Start watching folder for images |
| `unwatchShotFolder()` | server.js:1389 | Stop watching folder |

## Common Fixes

### Fix mismatched folderName
```javascript
// Update JSON to match disk
const diskFolder = '017_New_Title_8533361f'; // actual folder on disk
card.folderName = diskFolder;
card.thumbnailPath = card.thumbnailPath.replace(
  /shots\/[^/]+/,
  `shots/${diskFolder}`
);
```

### Clean up orphan folders
1. Check if the folder contains valuable assets
2. If empty or duplicate, safe to delete
3. If contains unique assets, either restore the card or move assets elsewhere

### Force full re-sync
Trigger a grid reorder (even a no-op drag) or restore a snapshot to force `syncFoldersWithStoryboard()` to run.
