---
tags: [overview, roadmap, planning]
created: 2024-12-15
description: Feature roadmap and development phases
---

# Storyboard Tool - Roadmap

## Completed
- [x] Grid-based storyboard with drag-and-drop reordering
- [x] Shot detail pages with prompts/notes editors
- [x] Auto-thumbnail when first image is added
- [x] Drag-drop file upload for images/videos
- [x] Folder renaming synced with card position/title
- [x] Git + GitHub backup (repo: HNTBO/storyboard-tool)

---

## Phase 1: Multi-Project Structure
**Goal:** Separate application code from project data

### Changes
- Projects stored in sibling folder: `../Storyboard_Projects/`
- Each project has its own `shots/` and `storyboard-data.json`
- App config points to active project via environment variable or config file
- Project selector in UI (dropdown or landing page)

### File Structure
```
Storyboard_Tool/           # Application code (git tracked)
  server.js
  public/
  package.json

Storyboard_Projects/       # Project data (separate, not in app repo)
  Castlevania/
    storyboard-data.json
    shots/
  OtherProject/
    storyboard-data.json
    shots/
```

### Files to Modify
- server.js: Dynamic project paths based on config
- Add: project selection endpoint/UI
- Update: all path references to use project-relative paths

---

## Phase 2: Read-Only Client Sharing
**Goal:** Generate shareable links for client preview

### Approach
- Link-based tokens (no login required)
- Generate random token per share link
- Token stored in project config with expiry (optional)
- Read-only mode: hide edit buttons, disable drag-drop, disable form inputs

### Implementation
- `GET /share/:token` - validates token, serves read-only view
- Share link generator in admin UI
- Middleware to detect read-only mode and restrict API writes

### Future (if needed)
- WorkOS integration for proper user accounts
- Editor vs viewer roles

---

## Phase 3: Timeline Snapshots
**Goal:** Save and compare different versions of the storyboard

### Options
1. **Git-based**: Commit storyboard-data.json at key moments, browse commits
2. **JSON versioning**: Save timestamped copies, UI to browse/restore

### Recommended: JSON versioning (simpler, doesn't require git knowledge)
- `snapshots/` folder per project
- Snapshot = copy of storyboard-data.json + metadata (name, date, notes)
- UI: List snapshots, preview, restore, compare side-by-side

---

## Phase 4: Local Agent API
**Goal:** Let Openclaw use the same app operations as the UI over a trusted LAN or Tailscale connection.

### Setup
- Main PC owns the app, project data, and media.
- The app runs on the dedicated local port `3765`.
- Electron stores LAN agent API settings and per-agent token hashes in the desktop config.
- Agent setup uses short-lived pairing codes instead of asking users to paste long-lived tokens into chat.
- Direct server development runs still require explicit LAN settings and an API token.
- Openclaw calls `/api/agent/*` endpoints instead of editing JSON/media files directly.

### Flow
1. Start the Electron app on the PC and select the project.
2. Start a pairing code from Settings > Agents.
3. Pair Openclaw with the PC LAN or Tailscale URL and the short-lived code.
4. Probe health and project state.
5. Use dry-run mutations before real writes.

---

## Decisions Made
- [x] Snapshots: metadata only (JSON), not media files
- [x] Agent access: trusted LAN/Tailscale API
- [x] Projects: location is configurable through Electron settings or `PROJECTS_DIR`
- [x] Client sharing: link-based tokens (no login)
- [x] Dev/prod separation: deferred (not needed yet)
