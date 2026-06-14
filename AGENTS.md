# Agent Instructions

Task tracking lives inside this repository. Keep project tasks, follow-ups, and implementation notes in the repo so future sessions can recover context from the checkout itself.

## Project Overview

Storyboard Tool is a full-stack web application for managing AI-assisted video production workflows. It was originally created for the Castlevania music video project and has evolved into a multi-project storyboarding system.

Core purpose: organize shot-by-shot video production with versioned assets, reusable characters, locations, objects, and prompt-generation support for image and video content.

## Repository Structure

```text
Storyboard_Tool/
├── server.js                 # Express backend and API routes
├── public/                   # Frontend: vanilla HTML/CSS/JS
├── middleware/               # Clerk authentication
├── electron/                 # Electron desktop app wrapper
├── docs/                     # Documentation hub
└── openclaw-skills/          # Project-local Openclaw API skill
```

Project data location is configurable. Do not assume a fixed parent directory; use the configured `PROJECTS_DIR`, the Electron app settings, or the relevant API response to determine where project data lives.

Example project data layout:

```text
Storyboard_Projects/{ProjectName}/
├── shots/                    # Versioned shot folders
├── characters/               # Character assets
├── locations/                # Location assets
├── objects/                  # Object assets
└── *.json                    # Storyboard, entity, and share data
```

## Technology Stack

- Backend: Express.js in `server.js`
- Authentication: Clerk, with public share link bypasses
- File uploads: Multer
- Data storage: JSON files, no database
- Frontend: vanilla JavaScript, separate HTML pages, no bundler
- Styling: centralized CSS in `public/css/styles.css`
- Drag and drop: Sortable.js
- Desktop app: Electron
- Agent integration: OpenClaw communicates with the app through the local API

## Electron And OpenClaw

The primary app experience can run through Electron. Electron starts the Express backend, opens the Storyboard Tool UI, and stores files through the configured project location.

OpenClaw integration is part of the app's supported workflow. Electron stores agent API settings in `%APPDATA%\Storyboard Tool\desktop-config.json`, starts the bundled server with those settings, and supports short-lived pairing codes for creating per-agent tokens. Paired tokens are stored as hashes; direct `npm run dev` server runs still need explicit env vars.

When working on agent-facing behavior, inspect the local API routes in `server.js` and the project-local skill/client under `openclaw-skills/`.

For local or trusted-network testing:

- Use the configured app port, commonly `3765`.
- Treat `/api/agent/*` routes as agent-facing API surface.
- Keep auth and token requirements intact.
- Do not expose the local server directly to the public internet.

## Development Commands

```bash
npm install
npm start
npm run dev
npm run check
```

Electron commands:

```bash
npm run electron:dev
npm run electron
npm run electron:build:win
npm run electron:build:mac
npm run electron:build:linux
```

## Environment Configuration

Common local `.env` values:

```text
PORT=3765
PROJECTS_DIR=path/to/projects
STORYBOARD_PROJECT=Castlevania
CLERK_SECRET_KEY=sk_...
CLERK_PUBLISHABLE_KEY=pk_...
```

Do not expose the local server directly to the public internet. Use a trusted LAN or Tailscale-style private network for remote agent testing.

## Key Files

Backend:

- `server.js` - Main Express application and API routes
- `middleware/clerk-auth.js` - Authentication wrapper

Frontend pages:

- `public/storyboard.html` - Main grid view
- `public/storyboard-detail.html` - Shot detail with versions
- `public/characters.html` and `public/character-detail.html`
- `public/locations.html` and `public/location-detail.html`
- `public/objects.html` and `public/object-detail.html`

Frontend JavaScript:

- `public/js/api.js` - API client and fetch calls
- `public/js/storyboard.js` - Grid management logic
- `public/js/storyboard-detail.js` - Shot detail logic
- `public/js/auth.js` - Clerk authentication UI

Documentation:

- `docs/project-overview.md` - Architecture deep dive
- `docs/roadmap.md` - Feature roadmap
- `docs/guides/` - How-to guides
- `docs/reference/` - API reference
- `docs/learnings/` - Technical notes

## Data Model

Storyboard cards use this general shape:

```json
{
  "id": "8533361f",
  "title": "Castle Drone",
  "gridPosition": 3,
  "status": "draft|wip|review|final",
  "thumbnailPath": "shots/003_Castle_Drone_8533361f/v01/images/...",
  "folderName": "003_Castle_Drone_8533361f"
}
```

Shot folders use versioned subfolders:

```text
shots/003_Castle_Drone_8533361f/
├── v01/
│   ├── images/
│   └── videos/
├── v02/
└── notes.md
```

Characters, locations, and objects use the same broad entity pattern:

```json
{
  "id": "vampire-001",
  "name": "The Vampire",
  "folderName": "vampire-001",
  "thumbnailPath": "characters/vampire-001/thumbnail.jpg"
}
```

Per-project JSON files include:

- `storyboard-data.json` - Grid layout, shot cards, status
- `characters-data.json` - Character registry
- `locations-data.json` - Location registry
- `objects-data.json` - Object registry
- `shares.json` - Public share link tokens

## API Patterns

All API routes are in `server.js`. Common patterns:

- `GET /api/cards` - List storyboard cards
- `POST /api/cards` - Create card
- `PUT /api/cards/:id` - Update card
- `DELETE /api/cards/:id` - Delete card
- `POST /api/cards/:id/versions/:version/images` - Upload image to version
- `GET|POST|PUT|DELETE /api/characters`
- `GET|POST|PUT|DELETE /api/locations`
- `GET|POST|PUT|DELETE /api/objects`
- `POST /api/share` - Create public share link
- `GET /api/shared/:token` - Access shared data without auth

## Frontend Conventions

- No build step: frontend files are served directly from `public/`.
- Prefer event delegation for dynamically rendered elements.
- Use existing helpers for toasts and loading states:

```javascript
Toast.success('Message');
Toast.error('Error message');
Loading.show();
Loading.hide();
```

Known UI interactions:

- Ctrl+click gallery images to set thumbnails.
- Double-click titles to edit inline.
- Drag and drop uses Sortable.js.

## Critical Systems

### Folder Naming And Sync

Read `docs/reference/folder-naming-system.md` before modifying folder rename, reorder, snapshot restore, thumbnail path, or cleanup logic.

Shot folders follow the pattern `{position}_{title_slug}_{id}`. Multiple operations can rename folders, and the frontend, backend, JSON, and disk must stay synchronized.

When debugging folder issues, check whether `folderName` in JSON matches the actual folder on disk. The 8-character ID suffix is the key for matching.

## UX Consistency Rules

- Card behavior must have feature parity across Storyboard, Characters, Locations, and Objects.
- If drag-to-reposition works on the Storyboard page, it must also work on Characters, Locations, and Objects pages.
- Do not implement a feature for one entity type without planning its rollout to the others.
- Core features like drag-and-drop, editing, selection, and thumbnail behavior should stay consistent across entity pages.

## Working In This Repository

When making changes:

1. Backend changes: edit `server.js`, then restart the server.
2. Frontend changes: edit files in `public/`, then refresh the browser.
3. No frontend build step is needed for normal browser work.
4. Follow existing patterns before adding new abstractions.
5. Test locally before committing.

## Session Completion

When ending a work session:

1. Run the relevant quality checks for any code you changed.
2. Verify the edited flows in the app before handing off.
3. Summarize any remaining follow-up work in your final handoff.

## Maintaining These Instructions

Update this file when project structure, development workflow, API patterns, data structures, or important conventions change.
