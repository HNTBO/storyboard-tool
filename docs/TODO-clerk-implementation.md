# TODO: Clerk Implementation

## Status: Ready for Implementation

The following files have been created and are ready to use:

### New Files Created

| File | Purpose | Status |
|------|---------|--------|
| `middleware/clerk-auth.js` | Server-side auth middleware | Ready |
| `public/js/auth.js` | Frontend auth helper (Clerk SDK loader) | Ready |
| `public/js/auth-fetch.js` | Fetch wrapper with auth tokens | Ready |
| `.env.example` | Environment variables template | Ready |
| `docs/clerk-implementation-plan.md` | Full implementation guide | Ready |
| `docs/clerk-server-changes.md` | Exact server.js changes needed | Ready |

### Modified Files

| File | Change | Status |
|------|--------|--------|
| `package.json` | Added @clerk/express, dotenv dependencies | Ready |

---

## Implementation Steps

### Step 1: Create Clerk Account

- [ ] Go to https://clerk.com and sign up
- [ ] Create a new application named "Storyboard Tool"
- [ ] Enable Email authentication (and optionally Google, GitHub)
- [ ] Copy `CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY`

### Step 2: Local Setup

- [ ] Create `.env` file from `.env.example`
- [ ] Add your Clerk keys to `.env`
- [ ] Run `npm install` to install new dependencies

### Step 3: Apply Server Changes

- [ ] Edit `server.js` following `docs/clerk-server-changes.md`
- [ ] Test locally: `npm run dev`
- [ ] Verify `/api/config` returns your publishable key
- [ ] Verify protected routes return 401 without auth

### Step 4: Frontend Integration

- [ ] Add auth scripts to HTML pages (see below)
- [ ] Test sign-in flow in browser
- [ ] Verify API calls work when signed in

### Step 5: Deploy to VPS

- [ ] Commit and push changes
- [ ] Create `.env` on VPS with production Clerk keys
- [ ] Pull and rebuild: `cd /var/www/storyboard && git pull && docker compose up -d --build`
- [ ] Test on https://tools.fmotion.fr

### Step 6: Remove Nginx Basic Auth

- [ ] Edit `/etc/nginx/sites-available/storyboard`
- [ ] Remove `auth_basic` lines
- [ ] Reload nginx: `nginx -t && systemctl reload nginx`

---

## HTML Page Changes

Add these script tags to each protected page (`storyboard.html`, `characters.html`, `locations.html`, `objects.html`):

### In `<head>`:
```html
<script src="/js/auth.js"></script>
<script src="/js/auth-fetch.js"></script>
```

### At start of `<body>`:
```html
<div id="clerk-user-button" style="position: fixed; top: 10px; right: 10px; z-index: 9999;"></div>
```

### Replace the existing DOMContentLoaded script with:
```html
<script>
(async function() {
  // Initialize auth
  await StoryboardAuth.initClerk();

  // Check if user is signed in
  if (!StoryboardAuth.isShareMode()) {
    const isAuth = await StoryboardAuth.requireAuth();
    if (!isAuth) {
      // Sign-in flow started, don't continue loading
      return;
    }

    // Mount user button
    StoryboardAuth.mountUserButton('#clerk-user-button');
  }

  // Enable authenticated fetch for all API calls
  enableAuthFetch();

  // Continue with existing page initialization...
  // (move existing init code here)
})();
</script>
```

---

## Quick Test Commands

```bash
# Test without auth (Clerk not configured)
curl http://localhost:3000/api/config
# Returns: {"clerkPublishableKey":null}

curl http://localhost:3000/api/storyboard
# Returns: storyboard data (no auth required when Clerk not configured)

# Test with auth (Clerk configured)
curl http://localhost:3000/api/config
# Returns: {"clerkPublishableKey":"pk_test_..."}

curl http://localhost:3000/api/storyboard
# Returns: 401 Unauthorized (no token)

curl -H "Authorization: Bearer <token>" http://localhost:3000/api/storyboard
# Returns: storyboard data
```

---

## Notes

- **Graceful degradation**: If Clerk keys are not set, the app runs without authentication (useful for local dev)
- **Share links**: Continue to work without authentication
- **Existing functionality**: All existing features remain unchanged
- **Password manager**: Clerk's sign-in UI is a proper form that works with password managers

---

## Files Summary

```
Storyboard_Tool/
├── middleware/
│   └── clerk-auth.js          ← NEW: Server auth middleware
├── public/
│   └── js/
│       ├── auth.js            ← NEW: Frontend auth helper
│       ├── auth-fetch.js      ← NEW: Authenticated fetch wrapper
│       └── api.js             ← UNCHANGED (uses fetch, which we override)
├── docs/
│   ├── clerk-implementation-plan.md   ← NEW: Full guide
│   ├── clerk-server-changes.md        ← NEW: Server.js diff
│   └── TODO-clerk-implementation.md   ← NEW: This file
├── .env.example               ← NEW: Template for environment
├── .env                       ← CREATE: Your actual keys (git-ignored)
├── package.json               ← MODIFIED: Added dependencies
└── server.js                  ← NEEDS CHANGES: See clerk-server-changes.md
```
