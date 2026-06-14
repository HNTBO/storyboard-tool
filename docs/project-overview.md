---
tags: [overview, architecture]
created: 2026-01-08
description: Project architecture and tech stack overview
---

# Project Overview

The Storyboard Tool is a local-first visual storyboard canvas for AI-assisted music video production.

## What It Does

- Grid-based storyboard with drag-and-drop reordering
- Shot detail pages with prompts, notes, images, and videos
- Reference library for characters, locations, and objects
- Token expansion for reusable prompt fragments
- Read-only sharing links inside the app
- Multi-project support with separate project data folders
- Openclaw LAN/Tailscale API for trusted local-agent workflows

## Tech Stack

```mermaid
graph TB
    HTML[Vanilla HTML/CSS/JS]
    Express[Express.js]
    Multer[Multer]
    Clerk[Clerk Auth]
    Electron[Electron]
    Files[Local JSON and media files]
    Openclaw[Openclaw Agent]

    HTML --> Express
    Electron --> Express
    Express --> Multer
    Express --> Clerk
    Express --> Files
    Openclaw --> Express
```

| Layer | Technology | Purpose |
|-------|------------|---------|
| Runtime | [[tech-guides/nodejs\|Node.js]] | JavaScript execution |
| Server | [[tech-guides/express\|Express]] | HTTP server and routing |
| File uploads | [[tech-guides/multer\|Multer]] | Image/video upload handling |
| Auth | [[tech-guides/clerk\|Clerk]] | Browser authentication where enabled |
| Desktop shell | Electron | Local desktop wrapper |
| Agent API | Openclaw over LAN/Tailscale | Trusted agent access to app operations |
| Version control | [[tech-guides/git\|Git]] + GitHub | Code management |

## Folder Structure

```text
Storyboard_Tool/
├── server.js              # Express backend
├── package.json           # npm scripts and dependencies
├── electron/              # Electron desktop wrapper
├── public/                # Browser UI
│   ├── index.html
│   ├── storyboard.html
│   ├── detail.html
│   ├── characters.html
│   ├── css/
│   └── js/
├── src/                   # TypeScript migration foundation
├── openclaw-skills/       # Project-local copy of Openclaw skill
└── docs/                  # Documentation
```

## Project Data

Project data lives outside the application repository:

```text
Storyboard_Projects/
└── ProjectName/
    ├── storyboard-data.json
    ├── shots/
    ├── characters/
    ├── locations/
    └── objects/
```

## Runtime Model

- Daily development runs with `npm run dev`.
- The local server defaults to `127.0.0.1:3765` when started directly.
- The Electron launcher stores Openclaw agent API settings in `%APPDATA%\Storyboard Tool\desktop-config.json` and passes them to the bundled server.
- Electron supports short-lived pairing codes and stores paired-agent tokens as hashes.
- Direct server runs still require explicit `AGENT_LAN_MODE=true`, `STORYBOARD_HOST=0.0.0.0`, and an `AGENT_API_TOKEN` for LAN/Tailscale agent access.
- Desktop packaging is handled through Electron and should be done only at release checkpoints.

## Related

- [[guides/electron-desktop-app]] — Desktop app workflow
- [[guides/openclaw-agent-api]] — Agent API setup
- [[guides/typescript-migration-plan]] — Migration plan
- [[index]] — Documentation hub
