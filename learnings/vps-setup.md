# VPS Setup Notes

## What is Nginx?
Nginx (pronounced "engine-ex") is a web server and reverse proxy. It sits in
front of your app and handles incoming web traffic.

In this project, Nginx:
- Listens on ports 80 (HTTP) and 443 (HTTPS).
- Routes requests for a domain (like tools.fmotion.fr) to your app running in Docker.
- Lets you add multiple subdomains later without changing the app itself.

## What is Let's Encrypt?
Let's Encrypt is a free service that gives you SSL certificates. An SSL
certificate enables HTTPS (the padlock).

In this project, Let's Encrypt:
- Proves you own the domain.
- Issues the certificate used by Nginx.
- Encrypts traffic so data is protected in transit.

## What is Certbot?
Certbot is the tool that talks to Let's Encrypt for you. It:
- Requests the SSL certificate.
- Proves you control the domain (using a TXT record or a temporary web check).
- Configures Nginx automatically when asked.

When you use a wildcard certificate (like `*.fmotion.fr`), Certbot will ask you
to add a DNS TXT record in OVH. This is the "DNS verification step."

## Certbot installation: apt vs snap
Both work. The main difference is version freshness.

- **snap**: newer Certbot versions, recommended by Certbot, good for long-term use.
- **apt**: older but stable, fits the default Ubuntu package system.

If you want the latest Certbot features, choose snap.

## Why both are needed
- Nginx handles the web traffic and routing.
- Let's Encrypt provides the HTTPS certificate that Nginx uses.

## How the pieces connect (simple diagram)

```text
Your browser
    |
    v
DNS (tools.fmotion.fr -> VPS IP)
    |
    v
Nginx (ports 80/443, SSL)
    |
    v
Docker container (Storyboard Tool)
```

---

## Full report (this whole adventure)

### Goal
Host the Storyboard Tool (and future tools, e.g. Rust) on a VPS, reachable via your domain, with HTTPS, and scalable to multiple apps.

### Domain + Notion constraint (why `fmotion.fr/tools` isn’t realistic)
- DNS can only point domains/subdomains to an IP, not a specific path like `/tools`.
- Because `fmotion.fr` is hosted by Notion, you can’t easily route just `fmotion.fr/tools` to your VPS.
- Best practice: use subdomains like `tools.fmotion.fr`, `rust.fmotion.fr`, etc.

### DNS propagation (how you verified it)
- DNS maps `tools.fmotion.fr` → `46.62.220.149`.
- You verified it with:
  - `nslookup tools.fmotion.fr` (returned `46.62.220.149`)

### Wildcard DNS (why you wanted it)
- You didn’t want to go to OVH for every new subdomain.
- You created a wildcard DNS record so any subdomain resolves to the VPS:
  - `*.fmotion.fr` → `46.62.220.149`
- You verified it with:
  - `nslookup bbubu.fmotion.fr` (returned `46.62.220.149`)

### Nginx (what it’s doing here)
- Nginx is the “front door” of the VPS:
  - listens on ports 80 (HTTP) and 443 (HTTPS)
  - routes requests for a domain to the correct internal app/container
- With wildcard DNS, Nginx should reject unknown subdomains so typos don’t accidentally expose anything.

### Docker (why you switched early)
- You plan to host multiple bespoke tools on one VPS.
- Docker helps keep apps isolated (“each app in its own box”) and easier to manage long-term.
- Pattern: Nginx routes subdomains to Docker containers.

### Let’s Encrypt + Certbot (what they are)
- Let’s Encrypt: free SSL certificates (enables HTTPS/padlock).
- Certbot: the tool that requests/renews certificates and performs domain validation.

### apt vs snap for Certbot
- snap: newer Certbot versions (often recommended by Certbot).
- apt: older but stable.
- You chose snap because it was more recent.
- You saw a “classic confinement” warning; Certbot needs broad system access, so `--classic` is expected.

### First SSH connection warning (why it happened)
- The first time you connect to a new server, SSH warns you it hasn’t seen this host key before.
- Answering `yes` stores the fingerprint locally so you won’t be asked again.

### Wildcard certificate (what it is, and why it required DNS TXT)
- A wildcard certificate covers all subdomains, e.g. `*.fmotion.fr`.
- Let’s Encrypt requires DNS-based validation for wildcard certs (TXT records under `_acme-challenge`).

### Manual TXT flow (what happened)
- You created `_acme-challenge.fmotion.fr` TXT records to prove domain control.
- You validated it with:
  - `dig TXT _acme-challenge.fmotion.fr`
- You initially got an error (“No TXT record found”), then verified it was present and succeeded.
- Certbot issued the certificate to:
  - `/etc/letsencrypt/live/fmotion.fr/fullchain.pem`
  - `/etc/letsencrypt/live/fmotion.fr/privkey.pem`
- But: manual mode does not auto-renew without extra automation.

### Auto-renew with OVH API (the tricky part)
- To auto-renew wildcard certs, Certbot must be able to create/remove TXT records automatically.
- That requires OVH API keys + correct permissions + an `ovh.ini` credentials file.

#### Nano “Write Out” (saving the file)
- In nano, “Write Out” means save:
  - `Ctrl+O` then `Enter`, then `Ctrl+X`

#### Credentials file (what you created)
- File: `/root/ovh.ini`
- Permissions locked down:
  - `chmod 600 /root/ovh.ini`

### The main blocker (OVH 403 Forbidden) and the fix
- Dry-run renew failed with:
  - `403 Client Error: Forbidden ... /domain/zone/`
- Root cause: the OVH token was missing a permission OVH requires for that endpoint.
- The permission that fixed it:
  - `GET /domain/zone/*`
- After adding it and recreating the token, this succeeded:
  - `/snap/bin/certbot renew --dry-run`

### Cleaning up old TXT records
- After automation worked, you removed the old manual TXT entries.
- You saw `ANSWER: 0` in `dig` output, which means “no TXT record exists right now”.
- The extra lines in `dig` output are normal DNS authority/metadata (not an error).

### Certbot service status (why “enabled inactive” is fine)
- `snap services certbot` showed the renew job as:
  - `enabled` and `inactive (timer-activated)`
- That’s expected: it only runs on a schedule, not continuously.

### Deploying the app (Docker + GitHub auth)
- You ran the Docker build/deploy on the VPS.
- When cloning the GitHub repo, you hit:
  - “Password authentication is not supported for Git operations.”
- Why: GitHub no longer accepts your normal account password for `git clone` over HTTPS.
- Fix options:
  - Use a GitHub Personal Access Token (PAT) as the “password”, or
  - Use SSH keys / a deploy key (best long-term)

### App URL (what to type in the browser)
- The app is served on the subdomain root:
  - `https://tools.fmotion.fr`
- No extra `/storyboard` path is needed.

### Access protection (IP allowlist)
- You wanted to prevent random people from editing/using the tool.
- We implemented an Nginx allowlist (only your IP can access).
- First attempt used a private IP (`172.21.64.1`) which cannot work on the public internet.
- You provided a public IPv6, but you got a `403` because your browser was actually reaching the server via IPv4.
- You discovered the real public IPv4 Nginx was seeing: `82.67.182.156`.
- Working allowlist pattern:
  - allow your IPv4 and IPv6, then `deny all`.

Example snippet inside the `server_name tools.fmotion.fr;` block:
```nginx
allow 82.67.182.156;
allow 2a01:e0a:e09:4860:70ad:384:a63f:25bd;
deny all;
```

### Why you got locked out (403)
- Nginx decides allow/deny based on the IP it sees for your request.
- If your ISP/device uses IPv4, allowing only IPv6 will block you (and vice versa).
- Best practice: allow both your stable IPv4 and your stable IPv6.

### Future: proper authentication
- IP allowlisting is a good first layer when you have a fixed IP.
- You plan to add Basic Auth later (username/password) for an additional layer of protection.
