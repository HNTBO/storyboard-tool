# Legacy Migration Specification

**Bead:** Storyboard_Tool-si4
**Status:** Design Complete
**Author:** Claude
**Date:** 2026-01-11

## Overview

This document specifies the logic for migrating legacy shot data to the new session-based architecture. It also covers the detection of externally-added files (files dropped directly into folders bypassing the app).

## Current Data Structures

### Session Structure
```json
{
  "id": "sess_xxxxxxxx",
  "shotId": "card-id",
  "number": 1,
  "subtitle": null,
  "status": "active|on_hold|completed|abandoned",
  "startedAt": "ISO timestamp",
  "lastActivityAt": "ISO timestamp",
  "completedAt": null,
  "events": []
}
```

### Event Structure
```json
{
  "id": "evt_xxxxxxxx",
  "type": "prompt|import|image_gen|video_gen|...",
  "timestamp": "ISO timestamp",
  "parentIds": ["evt_parent1", "evt_parent2"],
  "data": {
    "content": "...",
    "filenames": ["file1.png"],
    "mediaType": "images|videos"
  }
}
```

### Legacy File Locations
```
shots/{shot_folder}/
├── v01/
│   ├── images/           # Legacy image files
│   ├── videos/           # Legacy video files
│   ├── image_prompt.md   # Legacy prompt (single block or JSON array)
│   └── video_prompt.md
├── v02/, v03/...         # Additional versions
├── notes.md
└── prompts.md            # Old-style prompts
```

## Migration Algorithm

### Phase 1: Detect Files to Migrate

For each shot in a legacy project:

1. **Scan all version folders** (`v01/`, `v02/`, etc.)
2. **Collect files with timestamps:**
   ```
   {
     path: "v01/images/castle.png",
     filename: "castle.png",
     type: "image",
     version: "v01",
     mtime: <file modification time>,
     birthtime: <file creation time if available>
   }
   ```
3. **Collect prompts with timestamps:**
   - Parse `image_prompt.md` and `video_prompt.md`
   - If JSON array format (new), each block has its own timestamp
   - If plain text (old), use file mtime as timestamp

### Phase 2: Create Session 1

1. **Check if session_001 already exists** - if yes, skip migration for this shot
2. **Create session folder structure:**
   ```
   shots/{shot}/sessions/session_001/
   ├── session.json
   ├── images/
   └── videos/
   ```
3. **Initialize session.json:**
   ```json
   {
     "id": "sess_migrated_001",
     "shotId": "<shot-id>",
     "number": 1,
     "subtitle": "Migrated from legacy",
     "status": "completed",
     "startedAt": "<earliest file timestamp>",
     "lastActivityAt": "<latest file timestamp>",
     "completedAt": "<migration timestamp>",
     "events": []
   }
   ```

### Phase 3: Build Event Timeline

1. **Sort all items by timestamp** (prefer birthtime, fallback to mtime)
2. **Create events in chronological order:**

   **For each prompt block:**
   ```json
   {
     "id": "evt_mig_<hash>",
     "type": "prompt",
     "timestamp": "<prompt timestamp>",
     "parentIds": [],
     "data": {
       "content": "<prompt text>",
       "promptType": "image|video",
       "version": "v01"
     },
     "migrated": true,
     "unlinked": false
   }
   ```

   **For each media file:**
   ```json
   {
     "id": "evt_mig_<hash>",
     "type": "import",
     "timestamp": "<file timestamp>",
     "parentIds": [],
     "data": {
       "filenames": ["castle.png"],
       "mediaType": "images",
       "version": "v01",
       "originalPath": "v01/images/castle.png"
     },
     "migrated": true,
     "unlinked": true
   }
   ```

### Phase 4: Attempt Basic Linking

Simple heuristic linking (optional, can be refined later via node graph):

1. For each media file event, look backwards in timeline
2. If a prompt of matching type exists within 5 minutes prior, link them:
   ```json
   "parentIds": ["evt_mig_prompt_xxx"]
   ```
3. Mark as `"unlinked": false` if linked

## Unlinked Flag

The `unlinked` boolean on events indicates:

- `true`: File exists but has no known relationship to other events (orphaned)
- `false`: File has at least one parent (e.g., generated from a prompt)

**UI Treatment:**
- Unlinked events show with a distinct icon (e.g., broken chain)
- User can fix via node graph (future feature)

## External File Detection (Runtime)

When loading a shot, the app should:

1. **Scan version folders** for files not tracked in any session
2. **For untracked files:**
   - Create an event in the most recent active session
   - Or create a new session if none active
   - Mark as `"unlinked": true`
   - Type: `"import"` with `"source": "external"`

```json
{
  "id": "evt_ext_<hash>",
  "type": "import",
  "timestamp": "<file mtime>",
  "parentIds": [],
  "data": {
    "filenames": ["dropped_file.png"],
    "mediaType": "images",
    "version": "v01",
    "source": "external"
  },
  "unlinked": true
}
```

## Edge Cases

### 1. Same Timestamp
If multiple files have identical timestamps:
- Sort alphabetically by filename as secondary key
- Ensures deterministic ordering

### 2. Future Timestamps
If file timestamp is in the future (clock skew):
- Cap at current time
- Log warning

### 3. Corrupted/Missing Files
If file exists in event but not on disk:
- Mark event with `"missing": true`
- Don't delete the event (preserve history)

### 4. Already Migrated
Detection: `sessions/session_001/` exists with `"migrated": true` in any event
- Skip migration entirely for this shot
- Log: "Shot already migrated"

### 5. Empty Shots
Shots with no files or prompts:
- Don't create Session 1
- Let user create sessions naturally

### 6. Version Folders
Multiple versions (v01, v02, v03):
- All get migrated into Session 1
- Version info preserved in event data
- Future enhancement: could create separate sessions per version

## Implementation Order

1. **Bead ri7**: External file detection (runtime behavior)
2. **Bead mbd**: One-time legacy migration (uses same logic)
3. **Bead q4d**: Node graph for manual relationship editing

## Migration Trigger

Options (to be decided during implementation):
- **Manual button**: "Migrate Legacy Data" in project settings
- **Auto on load**: Detect legacy project, prompt user
- **CLI command**: `node migrate-legacy.js <project>`

Recommendation: Manual button with confirmation dialog.

## Rollback Strategy

Before migration:
- Create backup of `shots/` folder (or document how to restore)
- Migration only adds `sessions/` folders
- Original `v01/`, `v02/` folders remain untouched
- Rollback = delete `sessions/` folders

## Testing Checklist

- [ ] Empty shot (no files)
- [ ] Shot with only images
- [ ] Shot with images + videos
- [ ] Shot with prompts (old format)
- [ ] Shot with prompts (new JSON format)
- [ ] Shot with multiple versions
- [ ] Shot already having sessions
- [ ] File with future timestamp
- [ ] Files with identical timestamps
- [ ] External file detection after migration
