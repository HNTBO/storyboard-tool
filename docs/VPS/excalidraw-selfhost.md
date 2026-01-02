# Excalidraw Self‑Host (draw.fmotion.fr) + Custom Save/Load

This setup hosts a private Excalidraw instance at `draw.fmotion.fr` and adds a small API so you can save/load drawings from your VPS disk.

## What you get
- `draw.fmotion.fr` shows an Excalidraw UI with **Save** / **Save As** / **Load**.
- Drawings are stored on the server in `/var/www/excalidraw-data` as JSON files.
- Nginx Basic Auth protects the entire site (so the API is protected too).

## 1) DNS
With wildcard DNS (`*.fmotion.fr` → VPS), nothing to do in OVH.

## 2) Bring up the containers

On the VPS:
```bash
cd /var/www/storyboard
git pull
docker compose up -d --build
```

This starts two new services:
- `draw-web` (frontend)
- `draw-api` (backend storage API)

## 3) Add Nginx site for `draw.fmotion.fr`

Create a password file (pick your username):
```bash
apt-get update && apt-get install -y apache2-utils
htpasswd -c /etc/nginx/.htpasswd-draw Fred
```

Create Nginx config:
```bash
nano /etc/nginx/sites-available/draw
```

Paste:
```nginx
server {
  listen 80;
  server_name draw.fmotion.fr;
  return 301 https://$host$request_uri;
}

server {
  listen 443 ssl;
  server_name draw.fmotion.fr;

  ssl_certificate     /etc/letsencrypt/live/fmotion.fr/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/fmotion.fr/privkey.pem;

  auth_basic "Private";
  auth_basic_user_file /etc/nginx/.htpasswd-draw;

  client_max_body_size 50m;

  location /api/ {
    proxy_pass http://127.0.0.1:3101/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    proxy_pass http://127.0.0.1:3100/;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Enable it:
```bash
ln -sf /etc/nginx/sites-available/draw /etc/nginx/sites-enabled/draw
nginx -t && systemctl reload nginx
```

Visit:
- `https://draw.fmotion.fr`

