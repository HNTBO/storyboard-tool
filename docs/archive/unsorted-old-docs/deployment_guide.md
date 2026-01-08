# Deployment Guide (GitHub)

Deploy your Storyboard Tool to `tools.fmotion.fr` using Git + Docker.

## Step 0: Point Your Subdomain to the Server (OVH)

In your OVH DNS zone for `fmotion.fr`, add:

- Type: `A`
- Subdomain: `tools`
- Target: `46.62.220.149`
- TTL: default

Wait 5-60 minutes for DNS to update.

### Optional: Wildcard DNS (one-time setup)

If you want *any* subdomain to point to your VPS (so you never edit OVH again), add:

- Type: `A`
- Subdomain: `*`
- Target: `46.62.220.149`
- TTL: default

This makes `anything.fmotion.fr` resolve to your server. We will block unknown subdomains in Nginx so only the ones you configure actually respond.

## Step 1: Push Latest Changes

First, commit and push your local changes:

```powershell
cd "c:\Users\frede\Documents\aibox\Projects\Production\Castlevania\Storyboard_Tool"
git add .
git commit -m "Prepare for server deployment"
git push origin main
```

## Step 2: Upload and Run Setup Script

Before running, open `setup_server.sh` and set `CERTBOT_EMAIL` to your real email.

```powershell
scp "C:\Users\frede\Documents\aibox\Projects\Production\Castlevania\Storyboard_Tool\docs\VPS\setup_server.sh" root@46.62.220.149:/root/
ssh root@46.62.220.149
chmod +x setup_server.sh && ./setup_server.sh
```

## Step 3: Clone the Repo on Server

After setup completes, clone your project:

```bash
cd /var/www/storyboard
git clone https://github.com/HNTBO/storyboard-tool.git .
docker compose up -d --build
```

Notes:
- Project data is stored on the VPS at `/var/www/Storyboard_Projects` and mounted into the container.

## Step 4: Verify

Visit: `https://tools.fmotion.fr`

## HTTPS for Future Subdomains (Two Options)

Option A (simplest): issue a certificate per subdomain
- When you add `rust.fmotion.fr`, run:
  - `certbot --nginx -d rust.fmotion.fr -m you@fmotion.fr --agree-tos --non-interactive`

Option B (advanced): wildcard certificate for `*.fmotion.fr`
- This requires a DNS challenge in OVH (you must add a TXT record when Certbot asks).
- Use if you want *one* certificate for all subdomains.

---

## Future Updates

To deploy updates, SSH in and run:

```bash
cd /var/www/storyboard
git pull
docker compose up -d --build
```
