---
tags: [tech, clerk, authentication]
created: 2026-01-08
description: Hosted authentication service with SDK
---

# Clerk

Clerk is a **hosted authentication service** that provides polished login UI, user management, and session handling.

## Why Clerk?

| Feature | Benefit |
|---------|---------|
| **Zero auth code** | Pre-built login/signup pages |
| **Multiple providers** | Google, GitHub, Email out of the box |
| **User management** | Dashboard to view/manage users |
| **Free tier** | 10,000 monthly active users |

## How It Works

```
┌─────────────────────────────────────────────────────────────┐
│                     FRONTEND (Browser)                      │
│                                                             │
│  ClerkJS (via CDN)                                         │
│  ├── Handles sign-in/sign-out UI                           │
│  ├── Manages session                                       │
│  └── Provides getToken() for API calls                     │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     BACKEND (Express)                       │
│                                                             │
│  @clerk/express middleware                                  │
│  ├── clerkMiddleware() - Attaches auth to all requests     │
│  └── requireAuth() - Protects specific routes              │
└─────────────────────────────────────────────────────────────┘
```

## Backend Setup

```javascript
// server.js
require('dotenv').config();
const { clerkMiddleware, requireAuth } = require('@clerk/express');

// Attach auth to all requests
app.use(clerkMiddleware());

// Protect specific routes
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/share/')) {
    return next();  // Allow public share routes
  }
  return requireAuth()(req, res, next);  // Require auth for others
});
```

## Frontend Setup

```html
<script src="https://cdn.jsdelivr.net/npm/@clerk/clerk-js@latest/dist/clerk.browser.js"
        data-clerk-publishable-key="pk_..."></script>

<script>
  await window.Clerk.load();
  
  if (!window.Clerk.user) {
    window.Clerk.openSignIn();  // Show login modal
  }
</script>
```

## API Calls with Auth

```javascript
// Get token and include in requests
async function authFetch(url, options = {}) {
  const token = await window.Clerk.session.getToken();
  
  return fetch(url, {
    ...options,
    headers: {
      ...options.headers,
      'Authorization': `Bearer ${token}`
    }
  });
}
```

## Environment Variables

```env
CLERK_PUBLISHABLE_KEY=pk_test_...  # Frontend (public)
CLERK_SECRET_KEY=sk_test_...       # Backend (secret!)
```

## vs Other Auth

| Approach | Use when... |
|----------|-------------|
| **Nginx Basic Auth** | Just need to lock the door, don't care who |
| **Clerk** | App needs to know who's logged in |
| **DIY** | Want full control, learning exercise |

## Related

- [[authentication]] — Comparison of auth approaches
- [[express]] — Clerk integrates as Express middleware
- [[nginx]] — Can use Basic Auth instead for simple cases
