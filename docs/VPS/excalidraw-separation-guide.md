# Excalidraw Separation Guide

This guide documents the migration of Excalidraw from being nested inside Storyboard_Tool to its own standalone repository.

## What Changed

### Before (Messy)
```
Storyboard_Tool/
├── docker-compose.yml    ← 4 services (storyboard, syncthing, draw-api, draw-web)
├── draw_api/             ← Excalidraw backend nested here
├── draw_web/             ← Excalidraw frontend nested here
└── ...
```

### After (Clean)
```
Storyboard_Tool/
├── docker-compose.yml    ← 2 services (storyboard, syncthing)
└── ...

excalidraw-self-hosted/   ← NEW SEPARATE REPO
├── docker-compose.yml    ← 2 services (api, web)
├── api/                  ← Excalidraw backend
├── web/                  ← Excalidraw frontend
└── ...
```

## VPS Deployment Steps

Run these commands on the VPS to complete the migration.

### Step 1: Create GitHub Repository

First, create the new repo on GitHub:
1. Go to https://github.com/new
2. Name: `excalidraw-self-hosted`
3. Private (recommended)
4. Create

### Step 2: Push Local Code to GitHub

From your local machine (PowerShell):

```powershell
cd "c:\Users\frede\Documents\aibox\Projects\Production\excalidraw-self-hosted"
git init
git add .
git commit -m "Initial commit: self-hosted Excalidraw"
git remote add origin https://github.com/HNTBO/excalidraw-self-hosted.git
git branch -M main
git push -u origin main
```

### Step 3: Deploy Excalidraw on VPS

SSH into your VPS:

```bash
ssh root@46.62.220.149
```

Create directory and clone:

```bash
mkdir -p /var/www/excalidraw
cd /var/www/excalidraw
git clone https://github.com/HNTBO/excalidraw-self-hosted.git .
```

### Step 4: Handle Existing Data

Your existing Excalidraw data is at `/var/www/excalidraw-data`. We need to update the docker-compose to use this path:

```bash
# Edit docker-compose.yml to use existing data path
cd /var/www/excalidraw
nano docker-compose.yml
```

Change the volumes section for the api service:
```yaml
volumes:
  - /var/www/excalidraw-data:/data
```

Instead of the named volume.

Or run this sed command:
```bash
sed -i 's/excalidraw-data:\/data/\/var\/www\/excalidraw-data:\/data/' docker-compose.yml
```

### Step 5: Stop Old Excalidraw Containers

```bash
cd /var/www/storyboard
docker compose stop draw-api draw-web
docker compose rm -f draw-api draw-web
```

### Step 6: Start New Excalidraw

```bash
cd /var/www/excalidraw
docker compose up -d --build
```

### Step 7: Verify

```bash
# Check containers
docker ps | grep excalidraw

# Test API
curl http://localhost:3101/health

# Check logs
docker compose logs -f
```

### Step 8: Update Storyboard

Pull the updated Storyboard (without Excalidraw):

```bash
cd /var/www/storyboard
git pull
docker compose up -d --build
```

### Step 9: Verify Everything Works

Visit:
- https://tools.fmotion.fr (Storyboard)
- https://draw.fmotion.fr (Excalidraw)

Both should require Basic Auth login (user: Fred).

## Nginx Configuration

The existing Nginx config at `/etc/nginx/sites-available/draw` should continue to work unchanged, as the ports remain the same:
- Web: 127.0.0.1:3100
- API: 127.0.0.1:3101

## Rollback (If Something Goes Wrong)

If you need to rollback:

```bash
# Stop new Excalidraw
cd /var/www/excalidraw
docker compose down

# Restore old Storyboard with Excalidraw
cd /var/www/storyboard
git checkout HEAD~1 -- docker-compose.yml
docker compose up -d --build
```

## Cleanup (After Verification)

Once everything is working, you can optionally delete the old draw_api and draw_web folders from Storyboard_Tool:

```bash
# On VPS
cd /var/www/storyboard
rm -rf draw_api draw_web
```

And commit locally:
```powershell
# On local machine
cd "c:\Users\frede\Documents\aibox\Projects\Production\Castlevania\Storyboard_Tool"
git rm -r draw_api draw_web
git commit -m "Remove Excalidraw (moved to separate repo)"
git push
```

## Summary

| Component | Old Location | New Location |
|-----------|--------------|--------------|
| Excalidraw API | /var/www/storyboard/draw_api | /var/www/excalidraw/api |
| Excalidraw Web | /var/www/storyboard/draw_web | /var/www/excalidraw/web |
| Excalidraw Data | /var/www/excalidraw-data | /var/www/excalidraw-data (unchanged) |
| Storyboard | /var/www/storyboard | /var/www/storyboard (unchanged) |
