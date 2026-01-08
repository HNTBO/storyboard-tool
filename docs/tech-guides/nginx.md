---
tags: [tech, nginx, vps, ssl, authentication]
created: 2026-01-08
description: Web server and reverse proxy for routing and SSL
---

# Nginx

Nginx (pronounced "engine-ex") is a **web server and reverse proxy**. It's the "front door" of your VPS.

## What Nginx Does

1. **Routing** — Directs traffic to the right app based on subdomain
2. **SSL/HTTPS** — Handles encryption using Let's Encrypt certificates
3. **Authentication** — Can add Basic Auth password protection
4. **Load balancing** — Distributes traffic (if needed)

## How It Works

```
Internet → DNS → VPS → Nginx (ports 80/443) → Docker containers
                         │
                         ├─ tools.fmotion.fr    → port 3000 (storyboard)
                         ├─ draw.fmotion.fr     → port 3100 (excalidraw)
                         └─ bookmarks.fmotion.fr → port 3001 (bookmarks)
```

## Key Locations

| Path | Purpose |
|------|---------|
| `/etc/nginx/nginx.conf` | Main config (rarely edited) |
| `/etc/nginx/sites-available/` | All site configs |
| `/etc/nginx/sites-enabled/` | Active sites (symlinks) |
| `/etc/nginx/.htpasswd` | Password file for Basic Auth |

## Site Config Example

```nginx
server {
    listen 443 ssl;
    server_name tools.fmotion.fr;

    # SSL certificates
    ssl_certificate /etc/letsencrypt/live/fmotion.fr/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/fmotion.fr/privkey.pem;

    # Password protection
    auth_basic "Private";
    auth_basic_user_file /etc/nginx/.htpasswd;

    # Route to Docker container
    location / {
        proxy_pass http://localhost:3000;
    }
}
```

## Common Commands

```bash
# Test config syntax
nginx -t

# Reload config (no downtime)
sudo systemctl reload nginx

# Restart Nginx
sudo systemctl restart nginx

# View status
sudo systemctl status nginx

# Edit a site config
sudo nano /etc/nginx/sites-available/sitename

# Enable a site
sudo ln -sf /etc/nginx/sites-available/sitename /etc/nginx/sites-enabled/
```

## Password Management

```bash
# Change/add password for user
sudo htpasswd /etc/nginx/.htpasswd username

# Create NEW password file (overwrites!)
sudo htpasswd -c /etc/nginx/.htpasswd username

# View current users
cat /etc/nginx/.htpasswd
```

## Related

- [[docker]] — Apps that Nginx routes to
- [[vps-deployment]] — Full setup guide
- [[authentication]] — Auth options comparison
