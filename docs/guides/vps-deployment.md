---
tags: [guide, vps, deployment, docker, nginx, ssl]
created: 2026-01-08
description: Complete guide to deploying apps on the Hetzner VPS
---

# VPS Deployment Guide

Complete guide to deploying and managing applications on the Hetzner VPS at `46.62.220.149`.

## Architecture Overview

```
Internet
    │
    ▼
DNS (*.fmotion.fr → 46.62.220.149)
    │
    ▼
┌─────────────────────────────────────────────────────────────────┐
│                       VPS (Ubuntu)                               │
│                                                                  │
│  Nginx (ports 80/443)                                           │
│  ├── tools.fmotion.fr     → localhost:3000 (storyboard)        │
│  ├── draw.fmotion.fr      → localhost:3100 (excalidraw)        │
│  └── bookmarks.fmotion.fr → localhost:3001 (bookmarks)         │
│                                                                  │
│  Docker Stacks:                                                  │
│  ├── /var/www/storyboard/    (storyboard + syncthing)          │
│  ├── /var/www/excalidraw/    (draw-api + draw-web)             │
│  └── /var/www/bookmarks/     (bookmarks app)                   │
│                                                                  │
│  SSL: Let's Encrypt wildcard certificate (*.fmotion.fr)         │
└─────────────────────────────────────────────────────────────────┘
```

## Connecting to VPS

```bash
# SSH connection
ssh -p 42345 fred@46.62.220.149

# Or as root (if needed)
ssh root@46.62.220.149
```

## Deploying Updates

### Standard Deploy Flow

```bash
# 1. On VPS, navigate to app directory
cd /var/www/storyboard

# 2. Pull latest code
git pull

# 3. Rebuild and restart containers
docker compose up -d --build
```

### Quick Commands

```bash
# View running containers
docker ps

# View logs
docker compose logs -f

# Restart without rebuilding
docker compose restart

# Stop all containers
docker compose down
```

## Adding a New App

### 1. Create directory and clone repo

```bash
mkdir -p /var/www/newapp
cd /var/www/newapp
git clone https://github.com/username/repo.git .
```

### 2. Create Nginx site config

```bash
sudo nano /etc/nginx/sites-available/newapp
```

```nginx
server {
    listen 80;
    server_name newapp.fmotion.fr;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    server_name newapp.fmotion.fr;

    ssl_certificate /etc/letsencrypt/live/fmotion.fr/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fmotion.fr/privkey.pem;

    auth_basic "Private";
    auth_basic_user_file /etc/nginx/.htpasswd;

    location / {
        proxy_pass http://localhost:PORT;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### 3. Enable site and reload

```bash
sudo ln -sf /etc/nginx/sites-available/newapp /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl reload nginx
```

### 4. Start the app

```bash
cd /var/www/newapp
docker compose up -d --build
```

## SSL Certificate (Let's Encrypt)

The VPS uses a **wildcard certificate** for `*.fmotion.fr`.

### Auto-renewal

Certbot renews automatically via systemd timer. Check status:

```bash
sudo certbot renew --dry-run
snap services certbot
```

### Manual renewal (if needed)

```bash
sudo certbot renew
```

Certificate files are at:
- `/etc/letsencrypt/live/fmotion.fr/fullchain.pem`
- `/etc/letsencrypt/live/fmotion.fr/privkey.pem`

## Rebooting the Server

```bash
# Reboot (1-2 min downtime)
sudo reboot

# After reboot, start Docker apps
cd /var/www/storyboard && docker compose up -d
cd /var/www/excalidraw && docker compose up -d
```

## Troubleshooting

### App not loading

```bash
# Check if container is running
docker ps

# Check container logs
docker compose logs -f appname

# Check Nginx config
sudo nginx -t

# Check Nginx logs
tail -f /var/log/nginx/error.log
```

### Permission denied

```bash
# Fix file ownership
sudo chown -R $USER:$USER /var/www/appname
```

### Port already in use

```bash
# Find what's using a port
lsof -i :3000

# Kill a specific process
kill -9 PID
```

## Related

- [[docker]] — Container management
- [[nginx]] — Reverse proxy configuration
- [[git]] — Version control and deployment
- [[authentication]] — Nginx Basic Auth + Clerk
- [[syncthing-setup]] — File sync configuration
