# VPS Architecture Explained

A comprehensive guide to understanding VPS setup, Docker, reverse proxies, and authentication options. Written as a teaching document for non-developers.

---

## Current Setup Overview

### What Lives on the VPS (46.62.220.149)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       VPS (tools.fmotion.fr)                            │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│   ┌───────────────────────── Docker Compose ─────────────────────────┐  │
│   │                                                                   │  │
│   │   ┌─────────────┐   ┌─────────────┐   ┌─────────────────────┐   │  │
│   │   │ storyboard  │   │  syncthing  │   │    Excalidraw       │   │  │
│   │   │  (port 3000)│   │  (22000)    │   │  draw-web (3100)    │   │  │
│   │   │             │   │             │   │  draw-api (3101)    │   │  │
│   │   └─────────────┘   └─────────────┘   └─────────────────────┘   │  │
│   │         │                 │                     │               │  │
│   └─────────┼─────────────────┼─────────────────────┼───────────────┘  │
│             │                 │                     │                   │
│             ▼                 ▼                     ▼                   │
│   /var/www/Storyboard_Projects    /var/www/syncthing    /var/www/excalidraw-data │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### Current Problems Identified

1. **Excalidraw nested inside Storyboard_Tool** - Two unrelated apps in one repo
2. **Everything in one Docker Compose** - Can't manage services independently
3. **No authentication** - Apps are publicly accessible

---

## Key Concepts Explained

### What is Docker?

Docker packages applications into **containers** - isolated environments that include everything the app needs to run.

**Benefits:**
| Benefit | Explanation |
|---------|-------------|
| **Reproducibility** | Same environment on VPS as on your PC |
| **Isolation** | Each app in its own container, won't conflict |
| **Easy cleanup** | `docker compose down` removes everything cleanly |
| **Easy updates** | `docker compose up --build` rebuilds and restarts |

**When to use Docker:**
- Multi-service applications
- When you want exact environment matching
- When running multiple projects on one VPS (isolation becomes valuable)

**Alternative (systemd):**
For simple single apps, `systemctl` works fine. Example: `sudo systemctl restart bookmarks`

### All-in on Docker?

Going "all-in on Docker" for a VPS is a legitimate pattern:

```
VPS
├── /var/www/storyboard/docker-compose.yml     → storyboard + syncthing
├── /var/www/excalidraw/docker-compose.yml     → draw-api + draw-web
├── /var/www/bookmarks/docker-compose.yml      → bookmarks app
├── /var/www/nginx-proxy/docker-compose.yml    → reverse proxy + SSL
└── (future projects...)
```

Benefits compound over time:
- No version conflicts between apps
- No system package pollution
- Easy to experiment and clean up
- Easy to migrate to new VPS

---

## What is a Reverse Proxy?

### The Problem It Solves

When multiple apps run on one VPS, something needs to decide which app handles each request. That "something" is a **reverse proxy**.

### How It Works

```
Internet (all requests)
         │
         ▼
┌─────────────────────────────────────────────────┐
│              REVERSE PROXY (Nginx)              │
│                                                 │
│  "What subdomain did they ask for?"             │
│                                                 │
│  tools.fmotion.fr    → forward to port 3000    │
│  draw.fmotion.fr     → forward to port 3100    │
│  bookmarks.fmotion.fr → forward to port 3001   │
│                                                 │
│  Also handles:                                  │
│  - SSL certificates (HTTPS)                    │
│  - Authentication (optional)                   │
│  - Logging                                     │
└─────────────────────────────────────────────────┘
         │           │           │
         ▼           ▼           ▼
    storyboard   excalidraw   bookmarks
     (3000)       (3100)       (3001)
```

**Key insight:** Apps don't need to know about SSL, domain names, or authentication. They just listen on a simple port. The reverse proxy handles "internet-facing" concerns.

### Nginx Does Two Separate Jobs

1. **Routing** - Directing traffic to the right app based on subdomain
2. **Authentication** (optional) - Blocking unauthorized access

These are independent. You can route without auth, or add auth to some routes but not others.

---

## Authentication Options

### Two Categories of Auth

| Category | How it works | Examples |
|----------|--------------|----------|
| **Infrastructure-level** | Sits in front of apps, blocks unauthorized users | Nginx Basic Auth, Authelia, Tailscale |
| **Application-level** | SDK inside the app, app knows who the user is | Clerk, Lucia, DIY |

```
INFRASTRUCTURE-LEVEL (Nginx Basic Auth)
───────────────────────────────────────
Internet → [Auth Layer] → Your App (unchanged)
                │
                └── App doesn't know about auth
                    Proxy blocks unauthorized users


APPLICATION-LEVEL (Clerk)
─────────────────────────
Internet → Your App → [Clerk SDK] → Clerk's servers
                           │
                           └── App knows who the user is
                               Can show "Welcome, Fred"
                               Can have different permissions
```

### When to Use Which

| Approach | Use when... |
|----------|-------------|
| **Infrastructure auth** | You just want to lock the door. "Only I can access this." |
| **Application auth** | Your app needs to know who's logged in. User-specific data, permissions. |

### Option 1: Nginx Basic Auth

**What it is:** Username/password popup built into Nginx.

**Pros:**
- Built into Nginx, nothing extra to install
- Simple to configure (2-3 lines in config)
- Works immediately
- No code changes to apps

**Cons:**
- Browser popup (not a nice login page)
- One username/password for everything
- App doesn't know who logged in

**Best for:** Quick protection, personal tools

### Option 2: Authelia

**What it is:** Self-hosted authentication server.

**Pros:**
- Nice login page
- Multiple users, 2FA
- Single sign-on across apps

**Cons:**
- Another Docker container to manage
- More configuration
- More complexity

**Best for:** Multiple users, need polished experience

### Option 3: Clerk

**What it is:** Hosted authentication service with SDK.

**Pros:**
- Polished login page
- Google/GitHub/email sign-in
- App knows user identity (enables permissions, user-specific data)
- Free tier: 10,000 monthly active users

**Cons:**
- Requires code changes in each app
- Depends on external service

**Best for:** Apps that need user identity (who is this person?)

### Mixing Approaches

You can use different auth for different apps:

```
Internet → Nginx → Storyboard  → [Clerk inside app]
                → Excalidraw  → [Nginx Basic Auth]
                → Bookmarks   → [Clerk inside app]
```

Each app chooses its own strategy. The reverse proxy doesn't care.

---

## Recommended Architecture

### Target State

```
┌─────────────────────────────────────────────────────────────────────────┐
│                       VPS (46.62.220.149)                               │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  /var/www/storyboard/           ← Git repo #1                          │
│      └── docker-compose.yml     ← Only storyboard + syncthing          │
│                                                                         │
│  /var/www/excalidraw/           ← Git repo #2 (SEPARATE)               │
│      └── docker-compose.yml     ← Only draw-api + draw-web             │
│                                                                         │
│  /var/www/bookmarks/            ← Git repo #3                          │
│      └── docker-compose.yml     ← Bookmarks app                        │
│                                                                         │
│  Nginx (reverse proxy)                                                  │
│      tools.fmotion.fr       → storyboard:3000                          │
│      draw.fmotion.fr        → excalidraw:3100                          │
│      bookmarks.fmotion.fr   → bookmarks:3001                           │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### The Principle

**One App = One Repo = One Deployment**

Benefits:
- Independent deployments
- Clean git history
- Easier to understand
- Reusable (Excalidraw for other projects)

---

## Implementation Phases

### Phase 1: Immediate Protection (Nginx Basic Auth)

Add global Basic Auth to Nginx. One password protects everything.

### Phase 2: Structural Cleanup (Separate Excalidraw)

1. Create new repo: `excalidraw-self-hosted`
2. Move `draw_api/` and `draw_web/` there
3. Deploy to `/var/www/excalidraw` on VPS
4. Add DNS: `draw.fmotion.fr`
5. Remove from Storyboard's docker-compose

### Phase 3: Application Auth (Clerk)

1. Add Clerk SDK to Storyboard
2. Add Clerk SDK to Bookmarks
3. Move Nginx Basic Auth to per-location (keep for Excalidraw)
4. Remove Basic Auth from Clerk-protected apps

### Migration Path for Auth

```
BEFORE (global Basic Auth):
────────────────────────────
Nginx:
  auth_basic "Private";              ← One lock for all

  location /storyboard { proxy_pass ... }
  location /excalidraw { proxy_pass ... }


AFTER (Clerk on some, Basic Auth on others):
────────────────────────────────────────────
Nginx:
  location /storyboard {
    proxy_pass ...                   ← No auth, Clerk handles inside
  }

  location /excalidraw {
    auth_basic "Private";            ← Keep Basic Auth
    proxy_pass ...
  }
```

---

## Decision Framework

### Does my app need user identity?

| If answer is... | Then use... |
|-----------------|-------------|
| **No** - just needs to be private | Nginx Basic Auth |
| **Yes** - needs "your data vs my data" | Clerk (or similar) |

### Examples

| App | Needs user identity? | Auth choice |
|-----|---------------------|-------------|
| Storyboard | Yes (projects, sharing, collaboration) | Clerk |
| Bookmarks | Maybe (your bookmarks) | Clerk or Basic Auth |
| Excalidraw | No (just private drawings) | Nginx Basic Auth |
| Random test app | No | Nginx Basic Auth |

---

## Summary

1. **Docker** - Use it consistently across all VPS apps for isolation and reproducibility
2. **Reverse Proxy (Nginx)** - Routes traffic and can add authentication
3. **One app per repo** - Cleaner architecture, independent deployments
4. **Auth strategy** - Start with Nginx Basic Auth globally, add Clerk to apps that need user identity later
