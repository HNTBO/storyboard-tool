# Electron Desktop App Guide

This guide explains how to run Storyboard Tool as a standalone desktop application using Electron.

## What is Electron?

Electron is a framework that lets you build cross-platform desktop apps using web technologies. It bundles:
- **Chromium** - The browser engine (same as Chrome)
- **Node.js** - Server-side JavaScript runtime

Your web app runs inside this bundle, appearing as a native desktop application.

## Why Electron for Storyboard Tool?

| Benefit | Description |
|---------|-------------|
| **Local files** | Direct access to project files on your computer |
| **Local-first** | Run entirely on your machine |
| **Offline capable** | Works without internet (except for AI API calls) |
| **Native feel** | Desktop window, taskbar icon, file associations |
| **Same codebase** | No code changes needed from web version |

## Architecture

```
┌─────────────────────────────────────────┐
│           Electron App                   │
│  ┌─────────────────────────────────────┐ │
│  │         Main Process                │ │
│  │  (electron/main.js)                 │ │
│  │  - Spawns Express server            │ │
│  │  - Creates browser window           │ │
│  │  - Handles app lifecycle            │ │
│  └─────────────────────────────────────┘ │
│                    │                     │
│                    ▼                     │
│  ┌─────────────────────────────────────┐ │
│  │       Express Server                │ │
│  │  (server.js - child process)        │ │
│  │  - Serves API + static files        │ │
│  │  - Runs on localhost:3765           │ │
│  └─────────────────────────────────────┘ │
│                    │                     │
│                    ▼                     │
│  ┌─────────────────────────────────────┐ │
│  │       Renderer Process              │ │
│  │  (Chromium browser window)          │ │
│  │  - Loads http://localhost:3765      │ │
│  │  - Your web UI runs here            │ │
│  └─────────────────────────────────────┘ │
└─────────────────────────────────────────┘
```

## Quick Start

### Prerequisites

- Node.js 18+ installed
- npm (comes with Node.js)

### First Time Setup

```bash
cd Storyboard_Tool

# Install all dependencies including Electron
npm install
```

### Run in Development Mode

```bash
npm run electron:dev
```

This opens the app with DevTools visible for debugging.

### Run in Production Mode

```bash
npm run electron
```

## Building Installers

### Windows

```bash
npm run electron:build:win
```

Creates in `dist-electron/`:
- `Storyboard Tool Setup X.X.X.exe` - Installer
- `Storyboard Tool X.X.X.exe` - Portable version

### macOS

```bash
npm run electron:build:mac
```

Creates:
- `Storyboard Tool-X.X.X.dmg` - Disk image
- `Storyboard Tool-X.X.X-mac.zip` - Zipped app

### Linux

```bash
npm run electron:build:linux
```

Creates:
- `Storyboard-Tool-X.X.X.AppImage` - Universal package
- `storyboard-tool_X.X.X_amd64.deb` - Debian package

## Configuration

### Environment Variables

The Electron app respects these environment variables:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 3765 | Server port |
| `PROJECTS_DIR` | User data folder | Where projects are stored |
| `DISABLE_AUTH` | true (Electron) | Skip Clerk authentication |
| `NODE_ENV` | production | Set to `development` for DevTools |

### Projects Directory

By default, the desktop app stores projects in:

- **Windows**: `%APPDATA%\Storyboard Tool\Storyboard_Projects`
- **macOS**: `~/Library/Application Support/Storyboard Tool/Storyboard_Projects`
- **Linux**: `~/.config/Storyboard Tool/Storyboard_Projects`

To use a custom location, set `PROJECTS_DIR` before launching.

## File Structure

```
Storyboard_Tool/
├── electron/
│   ├── main.js         # Main process entry point
│   ├── preload.js      # Security bridge script
│   └── icons/          # App icons
│       ├── icon.ico    # Windows
│       ├── icon.icns   # macOS
│       └── icon.png    # Linux
├── server.js           # Express server (unchanged)
├── public/             # Web frontend (unchanged)
└── package.json        # Electron config in "build" section
```

## Key Concepts

### Main Process vs Renderer Process

| Main Process | Renderer Process |
|--------------|------------------|
| Node.js environment | Browser environment |
| Has full system access | Sandboxed (limited access) |
| Creates windows | Displays web content |
| Runs `electron/main.js` | Runs your HTML/JS |
| Single instance | One per window |

### Preload Script

The `preload.js` runs before your web page loads. It can expose specific Node.js functionality to the web page safely.

Currently minimal since our app communicates via HTTP:

```javascript
// electron/preload.js
contextBridge.exposeInMainWorld('electronAPI', {
  platform: process.platform,
  isElectron: true
});
```

Your frontend can detect Electron mode:

```javascript
if (window.electronAPI?.isElectron) {
  console.log('Running in Electron on', window.electronAPI.platform);
}
```

## Differences from Web Deployment

### Authentication

- **Web**: Clerk authentication required
- **Electron**: Auth disabled by default (single user, local machine)

To enable Clerk in Electron, set `DISABLE_AUTH=false` and provide Clerk keys.

### Share Links

Share links don't work in local mode because `localhost` is not accessible from the internet.

**Alternatives for sharing:**

1. **Export/Import** (planned) - Package project as zip for transfer
2. **Temporary tunnels** - Use ngrok/Cloudflare Tunnel for temporary public URL
3. **Trusted private access** - Use Tailscale or another private network when another device needs temporary access

### File Paths

The Electron app adjusts paths automatically:

- Development: Uses `../Storyboard_Projects` relative to server
- Production: Uses app's user data directory

## Troubleshooting

### App won't start

1. Check if port 3765 is already in use
2. Try running `npm start` first to verify server works
3. Check console output for errors

### Development port cleanup

`npm run dev` and `npm run electron:dev` run a dev-only preflight that frees the configured Storyboard Tool port when it is held by a stale Storyboard Tool process. This is a developer convenience for local crashes/restarts and should not be treated as packaged-app behavior.

Packaged builds do not run the cleanup by default. To opt in for a local experiment, set `STORYBOARD_CLEAR_PORTS_ON_START=true`. To disable it during development, set `STORYBOARD_DISABLE_PORT_CLEANUP=true`.

### "Server process exited unexpectedly"

The Express server crashed. Run in dev mode to see error:

```bash
npm run electron:dev
```

### White screen

Server may not have started. Check:
1. DevTools console for errors
2. That all dependencies are installed

### Build fails

1. Ensure you have icons in `electron/icons/` (or remove icon config)
2. On macOS, building Windows targets requires Wine
3. Check you have enough disk space (~500MB for build)

## Advanced Topics

### Custom Window Options

Edit `electron/main.js` to customize:

```javascript
mainWindow = new BrowserWindow({
  width: 1400,
  height: 900,
  // Frameless window (modern look)
  frame: false,
  titleBarStyle: 'hiddenInset',
  // Minimum size
  minWidth: 800,
  minHeight: 600,
});
```

### Auto-Updates

electron-builder supports auto-updates via electron-updater. To enable:

1. Add `electron-updater` dependency
2. Configure update server (GitHub releases, S3, etc.)
3. Add update check logic to main.js

### Code Signing

For distribution, you'll want to sign your app:

- **Windows**: Requires code signing certificate
- **macOS**: Requires Apple Developer account

Without signing:
- Windows shows "Unknown publisher" warning
- macOS blocks the app (requires right-click > Open)

## Performance Tips

1. **Startup time**: The app takes a few seconds to start because it spawns Node.js
2. **Memory**: Expect ~150-300MB RAM usage (Chromium is hungry)
3. **Disk**: Built app is ~150-200MB (mostly Chromium)

## Next Steps

- Add custom app icon (see `electron/icons/README.md`)
- Configure auto-updates for easy distribution
- Consider code signing for production release
- Implement export/import for sharing complete projects
