---
tags: [overview, architecture]
created: 2026-01-08
description: Project architecture and tech stack overview
---

# Project Overview

The **Storyboard Tool** is a visual storyboard canvas for AI-assisted music video production.

## What It Does

- **Grid-based storyboard** with drag-and-drop reordering
- **Shot detail pages** with prompts, notes, images, and videos
- **Reference library** for characters, locations, and objects
- **Token expansion** — Insert `{{character:Name}}` in prompts, expand to full descriptions
- **Read-only sharing** — Generate links for client preview
- **Multi-project support** — Separate projects with their own data

## Tech Stack

```mermaid
graph TB
    subgraph Frontend
        HTML[HTML/CSS/JS]
    end
    
    subgraph Backend
        Express[Express.js]
        Multer[Multer]
        Clerk[Clerk Auth]
    end
    
    subgraph Infrastructure
        Docker[Docker]
        Nginx[Nginx]
        VPS[Hetzner VPS]
    end
    
    HTML --> Express
    Express --> Multer
    Express --> Clerk
    Docker --> Express
    Nginx --> Docker
    VPS --> Nginx
```

| Layer | Technology | Purpose |
|-------|------------|---------|
| **Runtime** | [[nodejs]] | JavaScript execution |
| **Framework** | [[express]] | HTTP server and routing |
| **File Uploads** | [[multer]] | Image/video upload handling |
| **Auth** | [[clerk]] / [[nginx]] Basic Auth | User authentication |
| **Containers** | [[docker]] | Application packaging |
| **Reverse Proxy** | [[nginx]] | SSL, routing, auth |
| **Hosting** | Hetzner VPS | Ubuntu server |
| **File Sync** | Syncthing | PC ↔ VPS sync |
| **Version Control** | [[git]] + GitHub | Code management |

## Folder Structure

### Application Code

```
Storyboard_Tool/
├── server.js              # Express backend (main entry point)
├── package.json           # Dependencies
├── Dockerfile             # Docker image definition
├── docker-compose.yml     # Multi-container setup
├── public/                # Frontend files
│   ├── index.html         # Landing/project selector
│   ├── storyboard.html    # Main grid view
│   ├── detail.html        # Shot detail page
│   ├── characters.html    # Reference library
│   ├── css/               # Stylesheets
│   └── js/                # JavaScript modules
└── docs/                  # This documentation
```

### Project Data (Separate)

```
Storyboard_Projects/
└── Castlevania/
    ├── storyboard-data.json   # Shot metadata
    ├── shots/                 # Shot folders
    │   └── 001_Shot_Name_id/
    │       ├── images/
    │       └── videos/
    ├── characters/            # Character references
    ├── locations/             # Location references
    └── objects/               # Object references
```

## VPS Layout

```
/var/www/
├── storyboard/            # Storyboard Tool code
├── excalidraw/            # Excalidraw code
├── bookmarks/             # Bookmarks app code
├── Storyboard_Projects/   # Project data
└── excalidraw-data/       # Excalidraw drawings
```

## Domains

| Subdomain | Points To | Purpose |
|-----------|-----------|---------|
| tools.fmotion.fr | localhost:3000 | Storyboard Tool |
| draw.fmotion.fr | localhost:3100 | Excalidraw |
| bookmarks.fmotion.fr | localhost:3001 | Bookmarks |

## Related

- [[roadmap]] — Feature roadmap
- [[vps-deployment]] — Deployment guide
- [[index]] — Documentation hub
