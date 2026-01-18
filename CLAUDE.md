# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with this repository.

## Project Overview

**Storyboard Tool** is a full-stack web application for managing AI-assisted video production workflows. Originally created for the "Castlevania" music video project, it has evolved into a multi-project storyboarding system.

**Core Purpose:** Organize shot-by-shot video production with versioned assets, reusable characters/locations/objects, and AI prompt generation for image and video content.

## Repository Structure

```
Castlevania/
├── Storyboard_Tool/              # MAIN WEB APPLICATION
│   ├── server.js                 # Express backend (3500+ lines)
│   ├── public/                   # Frontend (vanilla HTML/CSS/JS)
│   ├── middleware/               # Clerk authentication
│   ├── electron/                 # Electron desktop app wrapper
│   │   ├── main.js               # Main process
│   │   ├── preload.js            # Preload script
│   │   └── icons/                # App icons
│   ├── docs/                     # Documentation hub
│   ├── draw_api/                 # Separate: JSON file storage API
│   └── draw_web/                 # Separate: Excalidraw drawing tool
│
├── Storyboard_Projects/          # DATA DIRECTORY
│   └── {ProjectName}/            # Per-project folders
│       ├── shots/                # Versioned shot folders
│       ├── characters/           # Character assets
│       ├── locations/            # Location assets
│       ├── objects/              # Object assets
│       └── *.json                # Data files (storyboard, entities, shares)
│
├── init_clip/                    # Original music video documentation
│   ├── Project Description - CastleVania.md
│   ├── CastleVania - Lyrics.md
│   └── Global Style Prompt - Gothic Oil Realism.md
│
├── castlevania-prompting/        # Claude skill for AI prompt generation
├── prompting-101.md              # Educational prompting guide
├── TODOs/                        # Task tracking documents
└── mockups/                      # UI design mockups
```

## Technology Stack

### Backend (`Storyboard_Tool/server.js`)
- **Framework:** Express.js
- **Authentication:** Clerk (with public share link bypass)
- **File handling:** Multer for uploads
- **Data storage:** JSON files (no database)
- **Static serving:** Express static middleware

### Frontend (`Storyboard_Tool/public/`)
- **Architecture:** Vanilla JavaScript (no framework, no build step)
- **Styling:** Single CSS file (`css/styles.css`)
- **Libraries:** Sortable.js for drag-and-drop
- **Pages:** Separate HTML files per feature area

### Separate Services
- **draw_api/** - Minimal Node.js server for JSON file storage (port 3101)
- **draw_web/** - Vite + React wrapper for Excalidraw

## Development Commands

```bash
# Start the main server (from Storyboard_Tool/)
npm start           # or: node server.js

# Development with auto-restart
npm run dev         # Uses nodemon

# Run all services with Docker
docker-compose up
```

## Electron Desktop App

The app can run as a standalone desktop application using Electron.

### Electron Commands

```bash
# Install dependencies (first time)
npm install

# Run in development mode (with DevTools)
npm run electron:dev

# Run in production mode
npm run electron

# Build installers
npm run electron:build:win    # Windows (.exe installer + portable)
npm run electron:build:mac    # macOS (.dmg)
npm run electron:build:linux  # Linux (.AppImage, .deb)
```

### Electron Files

- `electron/main.js` - Main process (spawns Express, creates window)
- `electron/preload.js` - Security bridge between web and Node
- `electron/icons/` - App icons for each platform

### How It Works

1. Electron launches and starts the Express server as a child process
2. A Chromium window opens pointing to `http://localhost:3000`
3. The app works identically to the browser version
4. Files are stored locally in the user's data directory

### Local vs Cloud

| Feature | Local (Electron) | Cloud (VPS) |
|---------|------------------|-------------|
| Primary use | Yes | Yes |
| Share links | No* | Yes |
| File access | Direct on disk | Via browser |
| Auth required | Optional | Yes (Clerk) |

*Share links require a publicly accessible server. For local use, consider export/import workflows instead.

## Key Files Reference

### Backend
- [server.js](server.js) - Main Express application with all API routes
- [middleware/clerk-auth.js](middleware/clerk-auth.js) - Authentication wrapper

### Frontend Pages
- [storyboard.html](public/storyboard.html) - Main grid view
- [storyboard-detail.html](public/storyboard-detail.html) - Shot detail with versions
- [characters.html](public/characters.html) / [character-detail.html](public/character-detail.html)
- [locations.html](public/locations.html) / [location-detail.html](public/location-detail.html)
- [objects.html](public/objects.html) / [object-detail.html](public/object-detail.html)

### Frontend JavaScript
- [js/api.js](public/js/api.js) - API client (all fetch calls)
- [js/storyboard.js](public/js/storyboard.js) - Grid management logic
- [js/storyboard-detail.js](public/js/storyboard-detail.js) - Shot detail logic
- [js/auth.js](public/js/auth.js) - Clerk authentication UI

### Data Files (per project in `Storyboard_Projects/{project}/`)
- `storyboard-data.json` - Grid layout, shot cards, status
- `characters-data.json` / `locations-data.json` / `objects-data.json` - Entity registries
- `shares.json` - Public share link tokens

## Data Model

### Shot/Card Structure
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

### Shot Folder Structure
```
shots/003_Castle_Drone_8533361f/
├── v01/
│   ├── images/     # Generated/uploaded images
│   └── videos/     # Generated/uploaded videos
├── v02/            # Additional versions
└── notes.md        # Optional notes
```

### Entity Structure (characters, locations, objects)
```json
{
  "id": "vampire-001",
  "name": "The Vampire",
  "folderName": "vampire-001",
  "thumbnailPath": "characters/vampire-001/thumbnail.jpg"
}
```

## API Patterns

All API routes are in `server.js`. Key patterns:

- **GET /api/cards** - List all storyboard cards
- **POST /api/cards** - Create new card
- **PUT /api/cards/:id** - Update card
- **DELETE /api/cards/:id** - Delete card
- **POST /api/cards/:id/versions/:version/images** - Upload image to version
- **GET/POST/PUT/DELETE /api/characters|locations|objects** - Entity CRUD
- **POST /api/share** - Create public share link
- **GET /api/shared/:token** - Access shared data (no auth required)

## Environment Configuration

Required in `Storyboard_Tool/.env`:
```
PORT=3000
PROJECTS_DIR=../Storyboard_Projects
STORYBOARD_PROJECT=Castlevania

# Clerk authentication
CLERK_SECRET_KEY=sk_...
CLERK_PUBLISHABLE_KEY=pk_...
```

## Frontend Conventions

### No Build Step
The frontend uses vanilla JS with no bundler. Files are served directly.

### Event Handling
- Uses event delegation for dynamically rendered elements
- Click handlers attached to container, filter by target

### UI Interactions
- **Ctrl+Click** on gallery images to set as thumbnail
- **Double-click** on titles to edit inline
- **Drag-and-drop** for reordering (Sortable.js)

### Toast Notifications
```javascript
Toast.success('Message');
Toast.error('Error message');
```

### Loading States
```javascript
Loading.show();
// ... async operation
Loading.hide();
```

## AI Prompting Integration

### Castlevania Prompting Skill (`castlevania-prompting/`)
A Claude Code skill for generating consistent prompts. Uses reference tags:
- `@wolf`, `@vampire`, `@woman` - Characters
- `@castle`, `@forest` - Locations
- `@mirror`, `@locket` - Objects

### Visual Style: Gothic Oil Realism
All generated content should maintain:
- Monochrome/black-and-white aesthetic
- Oil painting texture with visible brushwork
- Gothic horror imagery (ruins, decay, cathedral architecture)
- Cinematic composition with slow camera movements

Standard keywords: `gothic horror`, `dark oil painting`, `monochrome chiaroscuro`, `haunting realism`, `cathedral lighting`, `ruined divinity`, `mist and decay`, `painterly realism`

## Documentation

Full documentation is in [docs/](docs/):
- [project-overview.md](docs/project-overview.md) - Architecture deep-dive
- [roadmap.md](docs/roadmap.md) - Feature roadmap
- [guides/](docs/guides/) - How-to guides
- [reference/](docs/reference/) - API reference
- [learnings/](docs/learnings/) - Technical notes

## Critical Systems

These systems have complex interactions and are prone to subtle bugs. **Read the linked documentation before modifying related code.**

### Folder Naming & Sync System
**Read:** [docs/reference/folder-naming-system.md](docs/reference/folder-naming-system.md)

Shot folders follow the pattern `{position}_{title_slug}_{id}`. Multiple operations can rename folders (title change, reorder, snapshot restore), and the frontend/backend/disk must stay synchronized.

**When to consult the docs:**
- Debugging "folder not found" or thumbnail path errors
- Modifying title rename, reorder, or sync logic
- Investigating race conditions between concurrent operations
- Cleaning up orphan or conflict folders

**Quick diagnostics:** Check if `folderName` in JSON matches actual folder on disk. The 8-char ID suffix is the key for matching.

## Current TODOs

See `TODOs/` folder:
- `TODO-clerk-implementation.md` - Authentication refinements
- `TODO-excalidraw-migration.md` - Drawing tool integration
- `TODO-later.md` - Future enhancements

## Working in This Repository

### Consistency Rules
- **Feature Parity**: Core features (like drag-and-drop, editing, selection) must be consistent across all entity pages (Storyboard, Characters, Locations, Objects).
- **Repositioning**: If the user can reposition cards on one page, they must be able to do it on all pages.

When making changes:
1. **Backend changes** - Edit `server.js`, restart server
2. **Frontend changes** - Edit files in `public/`, refresh browser
3. **No build step needed** - Changes are immediate
4. **Test locally** before committing
5. **Follow existing patterns** - Check similar features for conventions

## Maintaining This Document

Claude Code is authorized to update this CLAUDE.md file when:
- New features are added that change conventions or patterns
- API endpoints are added or modified
- New data structures are introduced
- Development workflow changes
- The project structure evolves

Keep this document accurate and up-to-date as the project grows.
