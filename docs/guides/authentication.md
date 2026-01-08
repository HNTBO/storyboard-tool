---
tags: [guide, authentication, nginx, clerk]
created: 2026-01-08
description: Guide to authentication options and setup
---

# Authentication Guide

This guide covers authentication options for protecting your apps, from simple Nginx Basic Auth to Clerk integration.

## Two Categories of Auth

| Category | How it works | Examples |
|----------|--------------|----------|
| **Infrastructure-level** | Sits in front of apps, blocks unauthorized users | Nginx Basic Auth |
| **Application-level** | SDK inside the app, app knows who the user is | Clerk |

```
INFRASTRUCTURE-LEVEL (Nginx Basic Auth):
Internet → [Auth Layer] → Your App (unchanged)
                │
                └── App doesn't know about auth
                    Proxy blocks unauthorized users


APPLICATION-LEVEL (Clerk):
Internet → Your App → [Clerk SDK] → Clerk's servers
                           │
                           └── App knows who the user is
                               Can show "Welcome, Fred"
```

## When to Use Which

| Approach | Use when... |
|----------|-------------|
| **Nginx Basic Auth** | You just want to lock the door. "Only I can access this." |
| **Clerk** | Your app needs to know who's logged in. User-specific data. |

---

## Option 1: Nginx Basic Auth

**What it is:** Username/password popup built into Nginx.

**Pros:**
- Built into Nginx, nothing extra to install
- Simple to configure (2-3 lines in config)
- No code changes to apps

**Cons:**
- Browser popup (not a nice login page)
- One username/password for everything
- App doesn't know who logged in

### Setup

Create password file:
```bash
sudo htpasswd -c /etc/nginx/.htpasswd username
```

Add to Nginx site config:
```nginx
server {
    # ...
    auth_basic "Private";
    auth_basic_user_file /etc/nginx/.htpasswd;
}
```

Reload Nginx:
```bash
sudo systemctl reload nginx
```

### Managing Passwords

```bash
# Add/update user
sudo htpasswd /etc/nginx/.htpasswd username

# View users (shows hashed passwords)
cat /etc/nginx/.htpasswd

# Remove user
sudo htpasswd -D /etc/nginx/.htpasswd username
```

---

## Option 2: Clerk

**What it is:** Hosted authentication service with SDK.

**Pros:**
- Polished login page
- Google/GitHub/email sign-in
- App knows user identity
- Free tier: 10,000 MAU

**Cons:**
- Requires code changes
- Depends on external service

### Backend Setup

```javascript
require('dotenv').config();
const { clerkMiddleware, requireAuth } = require('@clerk/express');

app.use(clerkMiddleware());

// Protect API routes
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/share/')) {
    return next();  // Allow public share routes
  }
  return requireAuth()(req, res, next);
});
```

### Frontend Setup

```html
<script src="https://cdn.jsdelivr.net/npm/@clerk/clerk-js@latest/dist/clerk.browser.js"
        data-clerk-publishable-key="pk_..."></script>
```

```javascript
await window.Clerk.load();
if (!window.Clerk.user) {
  window.Clerk.openSignIn();
}
```

> See [[clerk]] for full implementation details.

---

## Current Setup

| App | Auth Method |
|-----|-------------|
| Storyboard (tools.fmotion.fr) | Nginx Basic Auth |
| Excalidraw (draw.fmotion.fr) | Nginx Basic Auth |
| Bookmarks (bookmarks.fmotion.fr) | Nginx Basic Auth |

## Related

- [[nginx]] — Where Basic Auth is configured
- [[clerk]] — Clerk integration details
- [[vps-deployment]] — Overall VPS setup
