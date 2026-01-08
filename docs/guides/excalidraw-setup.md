---
tags: [guide, excalidraw, vps, deployment]
created: 2026-01-08
description: Self-hosted Excalidraw at draw.fmotion.fr
---

# Excalidraw Self-Hosted

Private Excalidraw instance at `draw.fmotion.fr` with server-side save/load.

## What You Get

- `draw.fmotion.fr` with Excalidraw UI
- Save/Load buttons to store drawings on VPS
- Drawings stored at `/var/www/excalidraw-data`
- Protected by Nginx Basic Auth

## Architecture

```
┌──────────────────────────────────────────────┐
│  /var/www/excalidraw/                         │
│  └── docker-compose.yml                       │
│      ├── draw-web (port 3100) - Frontend     │
│      └── draw-api (port 3101) - Storage API  │
└──────────────────────────────────────────────┘
            │
            ▼
┌──────────────────────────────────────────────┐
│  /var/www/excalidraw-data/                    │
│  └── *.json  (saved drawings)                 │
└──────────────────────────────────────────────┘
```

## Nginx Configuration

Located at `/etc/nginx/sites-available/draw`:

```nginx
server {
    listen 443 ssl;
    server_name draw.fmotion.fr;

    ssl_certificate /etc/letsencrypt/live/fmotion.fr/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fmotion.fr/privkey.pem;

    auth_basic "Private";
    auth_basic_user_file /etc/nginx/.htpasswd-draw;

    location /api/ {
        proxy_pass http://127.0.0.1:3101/;
    }

    location / {
        proxy_pass http://127.0.0.1:3100/;
    }
}
```

## Deployment

```bash
cd /var/www/excalidraw
git pull
docker compose up -d --build
```

## Separate Repository

Excalidraw is in its own repository: `excalidraw-self-hosted`

This keeps it independent from the Storyboard Tool:
- Separate deployments
- Clean git history
- Reusable for other projects

## Related

- [[vps-deployment]] — VPS overview
- [[authentication]] — Auth configuration
- [[docker]] — Container management
