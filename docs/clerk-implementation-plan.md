# Clerk Authentication Implementation Plan

This document outlines how to add Clerk authentication to the Storyboard Tool.

## Overview

Clerk provides:
- **Backend SDK** (`@clerk/express`) - Protects API routes
- **Frontend SDK** (ClerkJS via CDN) - Handles sign-in UI and session tokens

Since Storyboard uses vanilla JavaScript (not React), we'll use ClerkJS via script tag.

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                          FRONTEND (Browser)                             │
│                                                                         │
│   ClerkJS (via CDN)                                                     │
│   ├── Handles sign-in/sign-out UI                                      │
│   ├── Manages session                                                   │
│   └── Provides getToken() for API calls                                │
│                                                                         │
│   Your JavaScript (api.js)                                              │
│   └── Includes Bearer token in API requests                            │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                          BACKEND (Express)                              │
│                                                                         │
│   @clerk/express middleware                                             │
│   ├── clerkMiddleware() - Attaches auth to all requests                │
│   └── requireAuth() - Protects specific routes                         │
│                                                                         │
│   Routes:                                                               │
│   ├── /share/* - PUBLIC (read-only, no auth required)                  │
│   ├── /api/share/* - PUBLIC (read-only API for share tokens)           │
│   └── /api/* - PROTECTED (requires authentication)                     │
└─────────────────────────────────────────────────────────────────────────┘
```

## What Changes

### Routes Classification

| Route Pattern | Auth Required | Notes |
|--------------|---------------|-------|
| `/share/:token` | No | Public read-only view |
| `/share/:token/*` | No | Public sub-pages |
| `/api/share/:token/*` | No | Public API for share viewers |
| `/api/*` (everything else) | **Yes** | Protected API routes |
| Static files (`/`, `/storyboard.html`, etc.) | No | But app checks auth client-side |

### Files to Modify

1. **server.js** - Add Clerk middleware, protect routes
2. **public/index.html** - Add Clerk script, redirect if not signed in
3. **public/storyboard.html** - Add Clerk script, auth check
4. **public/characters.html** - Add Clerk script, auth check
5. **public/locations.html** - Add Clerk script, auth check
6. **public/objects.html** - Add Clerk script, auth check
7. **public/js/api.js** - Add Bearer token to all fetch calls
8. **package.json** - Add @clerk/express dependency
9. **.env** - Add Clerk keys (create if doesn't exist)
10. **Dockerfile** - Ensure .env is handled properly

---

## Implementation Steps

### Step 1: Create Clerk Account & Application

1. Go to https://clerk.com and sign up
2. Create a new application
3. Choose authentication methods (Email, Google, etc.)
4. Copy your keys:
   - `CLERK_PUBLISHABLE_KEY` (starts with `pk_`)
   - `CLERK_SECRET_KEY` (starts with `sk_`)

### Step 2: Backend Changes

#### 2.1 Install Dependencies

```bash
cd Storyboard_Tool
npm install @clerk/express dotenv
```

#### 2.2 Update package.json

```json
{
  "dependencies": {
    "express": "^4.18.2",
    "multer": "^2.0.2",
    "@clerk/express": "^1.0.0",
    "dotenv": "^16.0.0"
  }
}
```

#### 2.3 Create .env file

```env
CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
```

#### 2.4 Update server.js

At the top of the file:
```javascript
require('dotenv').config();
const { clerkMiddleware, requireAuth, getAuth } = require('@clerk/express');
```

After `app.use(express.json())`:
```javascript
// Clerk middleware - attaches auth to all requests
app.use(clerkMiddleware());
```

Protect API routes (but NOT share routes):
```javascript
// Helper middleware for protected routes
const protectRoute = requireAuth({ signInUrl: '/' });

// Apply to all /api/* routes EXCEPT /api/share/*
app.use('/api', (req, res, next) => {
  // Allow share routes through without auth
  if (req.path.startsWith('/share/')) {
    return next();
  }
  // All other /api routes require auth
  return protectRoute(req, res, next);
});
```

#### 2.5 Add endpoint to get Clerk config

```javascript
// Public endpoint for frontend to get Clerk publishable key
app.get('/api/config', (req, res) => {
  res.json({
    clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY
  });
});
```

### Step 3: Frontend Changes

#### 3.1 Create auth helper (public/js/auth.js)

```javascript
// auth.js - Clerk authentication helper

let clerkLoaded = false;

async function initClerk() {
  if (clerkLoaded) return;

  // Get config from backend
  const config = await fetch('/api/config').then(r => r.json());

  // Load Clerk script
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/@clerk/clerk-js@latest/dist/clerk.browser.js';
  script.setAttribute('data-clerk-publishable-key', config.clerkPublishableKey);
  script.async = true;

  return new Promise((resolve, reject) => {
    script.onload = async () => {
      await window.Clerk.load();
      clerkLoaded = true;
      resolve();
    };
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function requireAuth() {
  await initClerk();

  if (!window.Clerk.user) {
    // Show sign-in modal
    window.Clerk.openSignIn();
    return false;
  }
  return true;
}

async function getAuthToken() {
  if (!window.Clerk?.session) return null;
  return await window.Clerk.session.getToken();
}

function getCurrentUser() {
  return window.Clerk?.user || null;
}

function signOut() {
  return window.Clerk?.signOut();
}
```

#### 3.2 Update api.js to include auth token

```javascript
// Wrap all fetch calls to include auth token
async function authFetch(url, options = {}) {
  const token = await getAuthToken();

  const headers = {
    ...options.headers,
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return fetch(url, {
    ...options,
    headers
  });
}

// Replace all fetch() calls with authFetch()
```

#### 3.3 Update HTML pages

Add to each protected page (storyboard.html, characters.html, etc.):

```html
<head>
  <!-- ... existing head content ... -->
  <script src="/js/auth.js"></script>
</head>
<body>
  <!-- Add user menu container -->
  <div id="clerk-user-button" style="position: fixed; top: 10px; right: 10px; z-index: 1000;"></div>

  <!-- ... existing body content ... -->

  <script>
    // Check auth before page loads
    (async () => {
      await initClerk();

      if (!window.Clerk.user) {
        // Not signed in - show sign-in
        const container = document.getElementById('clerk-user-button');
        window.Clerk.mountSignIn(container);
        return;
      }

      // Signed in - show user button
      window.Clerk.mountUserButton(document.getElementById('clerk-user-button'));

      // Continue with page initialization
      // ... existing init code ...
    })();
  </script>
</body>
```

### Step 4: Handle Share Links (No Auth)

Share pages should work without authentication. The share routes already bypass auth in the backend. On the frontend, detect share mode:

```javascript
// In storyboard.js, characters.js, etc.
const isShareMode = window.location.pathname.startsWith('/share/');

if (isShareMode) {
  // Don't require auth, don't show user button
  // Continue with read-only mode
} else {
  // Require auth
  await requireAuth();
}
```

### Step 5: Docker Configuration

#### 5.1 Update .dockerignore

```
.env
.env.local
```

#### 5.2 Update docker-compose.yml for production

```yaml
services:
  storyboard:
    build: .
    container_name: storyboard
    restart: unless-stopped
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - PROJECTS_DIR=/Storyboard_Projects
      - CLERK_PUBLISHABLE_KEY=${CLERK_PUBLISHABLE_KEY}
      - CLERK_SECRET_KEY=${CLERK_SECRET_KEY}
    volumes:
      - ../Storyboard_Projects:/Storyboard_Projects
```

#### 5.3 On VPS, create .env file

```bash
# On VPS at /var/www/storyboard/.env
CLERK_PUBLISHABLE_KEY=pk_live_...
CLERK_SECRET_KEY=sk_live_...
```

### Step 6: Remove Nginx Basic Auth (After Clerk Works)

Once Clerk is working, update Nginx to remove Basic Auth for Storyboard:

```nginx
# /etc/nginx/sites-available/storyboard
server {
  # ... SSL config ...

  # REMOVE these lines:
  # auth_basic "Private";
  # auth_basic_user_file /etc/nginx/.htpasswd;

  location / {
    proxy_pass http://localhost:3000;
    # ... rest of config ...
  }
}
```

Keep Basic Auth on Excalidraw since it doesn't have Clerk.

---

## Testing Checklist

- [ ] Sign-in flow works (modal appears, can log in)
- [ ] Signed-in user sees their avatar/user button
- [ ] API calls work when signed in
- [ ] API calls return 401 when not signed in
- [ ] Share links work without signing in
- [ ] Share viewers can see content but not edit
- [ ] Sign-out works
- [ ] Docker deployment works with env vars

---

## Future Enhancements

Once basic auth works, you could add:

1. **User-specific projects** - Store userId with projects
2. **Collaboration** - Multiple users on same project
3. **Roles** - Admin vs viewer permissions
4. **Audit log** - Track who made changes

---

## References

- [Clerk Express Quickstart](https://clerk.com/docs/expressjs/getting-started/quickstart)
- [Clerk JavaScript Quickstart](https://clerk.com/docs/quickstarts/javascript)
- [Clerk Express SDK Reference](https://clerk.com/docs/reference/express/overview)
- [Making Authenticated Requests](https://clerk.com/docs/guides/development/making-requests)
- [Session Tokens](https://clerk.com/docs/guides/sessions/session-tokens)
