# Server.js Changes for Clerk Integration

This document shows the exact changes needed in `server.js` to add Clerk authentication.

## Change 1: Add imports at the top

After the existing requires (around line 6), add:

```javascript
// Authentication
const { setupClerkMiddleware, protectApiRoutes, getUserId } = require('./middleware/clerk-auth');
```

## Change 2: Add Clerk middleware after express.json()

Find this line (around line 112):
```javascript
// Middleware
app.use(express.json());
```

Add after it:
```javascript
// Clerk authentication middleware
setupClerkMiddleware(app);
```

## Change 3: Add config endpoint (before share routes)

Add this new endpoint around line 114 (after the middleware setup):

```javascript
// ============ CONFIG ENDPOINT (PUBLIC) ============

// Public endpoint for frontend to get Clerk publishable key
app.get('/api/config', (req, res) => {
  res.json({
    clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY || null,
    // Add other public config here if needed
  });
});
```

## Change 4: Protect API routes

Find where the API routes start. Around line 340, before `app.get('/api/shares', ...)`, add:

```javascript
// ============ API ROUTE PROTECTION ============

// Protect all /api/* routes except /api/share/* and /api/config
app.use('/api', protectApiRoutes);
```

**Important**: This line must come AFTER the share routes (`/api/share/*`) are defined, but BEFORE the other API routes (`/api/shares`, `/api/projects`, etc.).

Actually, looking at the structure, the share routes are already defined before line 340. So placing the protection middleware right before line 340 (before `app.get('/api/shares'...)`) will work.

## Alternative: Full diff

Here's a unified diff of the changes:

```diff
--- a/server.js
+++ b/server.js
@@ -4,6 +4,9 @@ const fsSync = require('fs');
 const crypto = require('crypto');
 const multer = require('multer');

+// Authentication
+const { setupClerkMiddleware, protectApiRoutes, getUserId } = require('./middleware/clerk-auth');
+
 const app = express();
 const PORT = process.env.PORT || 3000;

@@ -109,6 +112,19 @@ async function findProjectByToken(token) {
 // Middleware
 app.use(express.json());

+// Clerk authentication middleware
+setupClerkMiddleware(app);
+
+// ============ CONFIG ENDPOINT (PUBLIC) ============
+
+// Public endpoint for frontend to get Clerk publishable key
+app.get('/api/config', (req, res) => {
+  res.json({
+    clerkPublishableKey: process.env.CLERK_PUBLISHABLE_KEY || null,
+  });
+});
+
 // ============ READ-ONLY SHARE ROUTE ============

 // Serve read-only view for share links
@@ -337,6 +353,11 @@ app.get('/api/share/:token/objects', async (req, res) => {
   }
 });

+// ============ API ROUTE PROTECTION ============
+
+// Protect all /api/* routes except /api/share/* and /api/config
+app.use('/api', protectApiRoutes);
+
 // ============ SHARE MANAGEMENT (protected) ============

 app.get('/api/shares', async (req, res) => {
```

## Verification

After making these changes:

1. Without Clerk configured (no .env): App should work as before, no auth required
2. With Clerk configured:
   - `/api/config` returns the publishable key
   - `/api/share/*` routes work without auth
   - All other `/api/*` routes require auth (return 401 if not authenticated)
   - Share page routes (`/share/:token`) work without auth

## Testing locally

```bash
# 1. Install new dependencies
npm install

# 2. Copy .env.example to .env (leave Clerk keys empty to test without auth)
cp .env.example .env

# 3. Start the server
npm run dev

# 4. Test config endpoint
curl http://localhost:3000/api/config
# Should return: {"clerkPublishableKey":null}

# 5. Test protected endpoint (should work without auth since Clerk not configured)
curl http://localhost:3000/api/storyboard
```

Once you add Clerk keys to .env, the protected routes will require authentication.
