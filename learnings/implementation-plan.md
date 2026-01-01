# Storyboard Tool - Implementation Plan

## Overview

A local web application for managing the Castlevania music video storyboard. Built with Node.js and [[what-is-express|Express]] for the backend, vanilla HTML/CSS/JavaScript for the frontend.

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Browser (Frontend)                      │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐  │
│  │  Grid View  │  │ Detail Page │  │   Grid Controls     │  │
│  │  (index)    │  │ (per shot)  │  │  (columns, slots)   │  │
│  └─────────────┘  └─────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            │
                            │ HTTP (fetch API)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                   Express Server (Backend)                   │
│                      server.js @ port 3000                   │
│  ┌───────────────────────────────────────────────────────┐  │
│  │                    API Endpoints                       │  │
│  │  GET/PUT  /api/storyboard      → storyboard-data.json │  │
│  │  POST     /api/shots           → create shot folder   │  │
│  │  GET      /api/shots/:id       → shot details + files │  │
│  │  PUT      /api/shots/:id/...   → update prompts/notes │  │
│  │  DELETE   /api/shots/:id       → remove shot          │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                            │
                            │ File System (fs)
                            ▼
┌─────────────────────────────────────────────────────────────┐
│                    File System (Data)                        │
│  Storyboard_Tool/                                            │
│  ├── data/                                                   │
│  │   └── storyboard-data.json   ← Grid state, card list     │
│  ├── shots/                                                  │
│  │   └── {shot-slug}/           ← One folder per shot       │
│  │       ├── images/            ← Generated images          │
│  │       ├── videos/            ← Generated videos          │
│  │       ├── prompts.md         ← Image/video prompts       │
│  │       └── notes.md           ← Process documentation     │
│  └── public/                    ← Static frontend files     │
│      ├── index.html                                          │
│      ├── detail.html                                         │
│      ├── styles.css                                          │
│      └── app.js                                              │
└─────────────────────────────────────────────────────────────┘
```

## Data Flow

### Creating a Shot
1. User enters shot title in modal
2. Frontend POSTs to `/api/shots` with `{ title: "Mirror Reflection" }`
3. Backend:
   - Slugifies title → `mirror-reflection`
   - Creates folder structure: `shots/mirror-reflection/{images,videos}/`
   - Creates template `prompts.md` and `notes.md`
   - Adds card entry to `storyboard-data.json`
   - Returns the new card object
4. Frontend adds card to grid

### Reordering Cards (Drag & Drop)
1. User drags card to new position
2. Frontend updates `gridPosition` for affected cards
3. Frontend PUTs entire storyboard to `/api/storyboard`
4. Backend saves to `storyboard-data.json`

### Viewing Shot Details
1. User clicks card
2. Frontend navigates to `detail.html?id={shot-id}`
3. Frontend GETs `/api/shots/{id}`
4. Backend reads:
   - Card data from `storyboard-data.json`
   - File listings from `shots/{id}/images/` and `shots/{id}/videos/`
   - Content from `prompts.md` and `notes.md`
5. Frontend displays everything

## Current Features

### Grid View
- 50-slot grid (configurable)
- Drag and drop reordering
- Status cycling: draft → in-progress → approved
- Add shot at specific position or next available
- Column count: 5, 8, 10, or 12
- Responsive layout toggle

### Detail Page
- View all images and videos in shot folder
- Edit prompts and notes (auto-saves)
- Set thumbnail from available images
- Image lightbox preview

### Folder Structure (per shot)
```
shots/mirror-reflection/
├── images/      ← Drop your generated images here
├── videos/      ← Drop your video clips here
├── prompts.md   ← Pre-filled template with style keywords
└── notes.md     ← Pre-filled template for process notes
```

## Tech Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| Backend | Node.js + [[what-is-express\|Express]] | API server, file operations |
| Frontend | Vanilla HTML/CSS/JS | No build step, simple to understand |
| Data | JSON + Markdown files | Human-readable, git-friendly |
| Styling | CSS with Gothic theme | Matches project aesthetic |

## Key Files

| File | Purpose |
|------|---------|
| `server.js` | Express server with all API endpoints |
| `public/index.html` | Grid view page |
| `public/detail.html` | Shot detail page |
| `public/app.js` | Frontend JavaScript |
| `public/styles.css` | Gothic dark theme |
| `data/storyboard-data.json` | Grid state and card metadata |

## Running the Tool

```bash
cd Storyboard_Tool
npm start
# Open http://localhost:3000
```

## Related

- [[what-is-express]] - Understanding the Express framework
