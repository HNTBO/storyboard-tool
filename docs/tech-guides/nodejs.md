---
tags: [tech, nodejs, backend]
created: 2026-01-08
description: Introduction to Node.js runtime and npm package management
---

# Node.js

Node.js is a **JavaScript runtime** that lets you run JavaScript outside of a browser. It's what powers the Storyboard Tool's backend.

## Why Node.js?

| Benefit | Explanation |
|---------|-------------|
| **Same language everywhere** | JavaScript on frontend AND backend |
| **Fast I/O** | Non-blocking, great for file operations |
| **Huge ecosystem** | npm has packages for everything |

## Key Concepts

### The Runtime
- Node.js reads your `.js` files and executes them
- Entry point is typically `server.js` or `index.js`
- Runs until you stop it or it crashes

### npm (Node Package Manager)
- Installs dependencies listed in `package.json`
- Downloads packages to `node_modules/` folder
- Lock file (`package-lock.json`) ensures consistent versions

## Common Commands

```bash
# Install all dependencies from package.json
npm install

# Add a new package
npm install express

# Run the app (production)
npm start

# Run with auto-reload (development)
npm run dev

# Stop all Node processes (Windows)
npm run stop
```

## In This Project

```javascript
// server.js entry point
const express = require('express');
const app = express();
app.listen(3000);  // Server runs on localhost:3000
```

The `package.json` defines:
- **name**: Project identifier
- **scripts**: Shortcut commands (`npm start`, `npm run dev`)
- **dependencies**: Required packages

## Related

- [[express]] — Web framework running on Node.js
- [[multer]] — File upload handling
