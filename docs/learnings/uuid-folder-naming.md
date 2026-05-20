---
tags: [learning, architecture, file-handling]
created: 2024-12-15
description: Stable folder naming using UUIDs to prevent path breakage
---

# UUID-Based Folder Naming System

## Problem Solved

When folders are named after shot titles (e.g., `mirror-reflection/`), renaming a shot breaks:
- File paths in the JSON data
- Thumbnail references
- Any external links to the folder

File-sync tools often solve this with stable folder IDs: abstract identifiers that never change even when the visible name changes.

## Solution: Stable UUID + Human-Readable Name

Folder format: `001_Mirror_Reflection_a3f8b2c1`

| Part | Purpose | Changes When |
|------|---------|--------------|
| `001` | Position number (3 digits) | Drag-and-drop reorder |
| `Mirror_Reflection` | Title (underscores) | Title edit |
| `a3f8b2c1` | 8-char UUID | **Never** |

## Data Model

```json
{
  "id": "a3f8b2c1",           // Stable 8-char UUID (used for API routes)
  "title": "Mirror Reflection",
  "gridPosition": 1,
  "folderName": "001_Mirror_Reflection_a3f8b2c1",  // Current folder name
  "thumbnailPath": "shots/001_Mirror_Reflection_a3f8b2c1/images/thumb.jpg"
}
```

> [!tip] Key Insight
> The `id` field is the stable reference used in URLs and API calls. The `folderName` changes whenever title or position changes, but the `id` stays constant.

## When Folders Rename

1. **Title edit** (from grid or detail page)
   - Server builds new folder name with same ID
   - Renames folder on disk
   - Updates `folderName` and `thumbnailPath` in JSON
   - Returns new `folderName` to frontend

2. **Drag-and-drop reorder**
   - Frontend updates `gridPosition` values
   - Server compares current `folderName` vs expected name
   - Renames any folders that don't match
   - Returns updated cards to frontend

## Implementation Details

### UUID Generation
```javascript
const crypto = require('crypto');
function generateShortId() {
  return crypto.randomBytes(4).toString('hex'); // 8 hex characters
}
```

### Folder Name Builder
```javascript
function buildFolderName(position, title, id) {
  const posStr = String(position).padStart(3, '0');
  const titleSlug = slugifyForFolder(title);
  return `${posStr}_${titleSlug}_${id}`;
}
```

## Bug Fix: Detail Page Rename

Initial implementation had a bug where renaming from the detail page would break folder sync.

**Root cause**: The frontend wasn't capturing the new `folderName` from the server response after a title update. Subsequent operations used the stale folder name.

**Fix**: Both `detail.js` and `grid.js` now update local `folderName` from server response:
```javascript
const response = await API.updateTitle(shotId, newTitle);
if (response.folderName) {
  shotData.folderName = response.folderName;
}
```
