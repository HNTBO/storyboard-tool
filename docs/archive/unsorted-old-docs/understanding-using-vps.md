# Understanding & Using Your VPS (Ubuntu)

This doc explains what you’re seeing on a typical Ubuntu VPS, how to navigate it, and how tools like `apt`, `snap`, Docker, and Nginx fit together.

---

## 1) "Why do I only see a few files when I `ls`?"

When you do this:

```bash
ls
```

…you are listing the **current folder** only.

If you’re logged in as `root`, your default folder is usually:
- `/root`

So when you saw only a few entries, that was just the contents of **root’s home folder**, not the whole server.

To see the “real top level” of the server, go to `/`:

```bash
cd /
ls
```

---

## 1.1) SSH fingerprints (the “authenticity of host” prompt)

The first time you SSH into a new server, you may see a message like:

```text
The authenticity of host 'X.X.X.X' can't be established...
Are you sure you want to continue connecting (yes/no/[fingerprint])?
```

What it means:
- SSH is warning you: “I have never seen this server before, so I can’t be sure it’s really your server.”
- The “fingerprint” is the server’s identity. SSH stores it locally so next time it can detect “this server changed”.

What to do:
- If you just created the VPS and the IP is correct, answering `yes` is normal.
- If you get this warning for a server you’ve connected to before, stop and investigate (it can mean the server was rebuilt, or in rare cases, a man-in-the-middle attack).

Where it’s stored:
- On Windows, SSH saves known host fingerprints in your `known_hosts` file (SSH uses it to warn you if the server identity changes).

---

## 2) Typical Ubuntu folder organization (mental map)

Think of `/` as “C:\” on Windows (the top of everything).

```text
/                       (filesystem root)
├─ bin/                 basic commands (ls, cp, mv…)
├─ sbin/                admin commands
├─ etc/                 system configuration (nginx, ssh, certbot…)
│  ├─ nginx/            Nginx config lives here
│  └─ letsecrypt/       SSL certificates (Let’s Encrypt) live here
├─ var/                 “variable” data that changes (logs, websites, caches)
│  ├─ log/              logs (Nginx logs, system logs)
│  └─ www/              common place for web apps/data
├─ home/                normal users’ folders (e.g. /home/frede)
├─ root/                root user’s home folder (what you listed)
├─ usr/                 most installed programs & libraries
├─ tmp/                 temporary files
└─ opt/                 optional third‑party software (sometimes)
```

What you’ll use most:
- `/etc` for configuration
- `/var/log` for logs
- `/var/www` for web projects and data

---

## 3) `apt` vs `snap` (and the Scoop / winget analogy)

### `apt` (closest to winget)
`apt` installs **Ubuntu packages** from Ubuntu repositories.

- Very standard for servers.
- Installs files into normal Linux locations (like `/usr`, `/etc`, `/var`).
- Versions can be older because Ubuntu prioritizes stability.

Useful commands:
```bash
apt update
apt install <package>
apt remove <package>
```

### `snap` (not “another apt”)
`snap` installs **bundled apps** (“snaps”) that include their own dependencies.

Key differences:
- Snaps are managed by a background service called `snapd`.
- Snaps often auto-update by default.
- Snaps live mostly under:
  - `/snap` (mount points)
  - `/var/snap/<app>/` (app data)
  - `/var/lib/snapd/` (snap system data)

Analogy:
- `apt` ≈ “system packages” (like winget installing software into standard locations)
- `snap` ≈ “app bundles managed by a service” (closer in spirit to “self-contained installs”)

For Certbot specifically:
- You saw a warning about **classic confinement**.
- That’s normal: Certbot needs full system access to edit Nginx and certificates, so it uses `--classic`.

Useful commands:
```bash
snap list
snap install <package>
snap remove <package>
snap services
```

---

## 4) Docker containers: one service vs many services

On a VPS, you can run many apps at the same time.

Typical pattern:
- **One container = one service**
  - Storyboard tool container
  - Syncthing container
  - Database container (if you add one later)

Then you run them together using **Docker Compose**.

This is totally normal:
- Storyboard Tool + Syncthing + other tools on the same VPS

Docker makes this easier because each service is isolated and can be updated independently. \
Docker Compose is a way to run multiple Docker containers together as one “app stack,” using a single config file (docker-compose.yml).

What it gives you:

One file describes everything: which containers to run, ports, volumes (folders), environment variables.
One command to start/stop/update the whole stack:
docker compose up -d
docker compose down
docker compose up -d --build (update/rebuild)
It keeps containers on the same private network so they can talk to each other easily (e.g., app + database + syncthing).

---

## 5) Where Nginx fits (routing subdomains to containers)

Nginx is the “front door” of your VPS:
- It listens on ports:
  - `80` (HTTP)
  - `443` (HTTPS)
- It receives requests like:
  - `https://tools.fmotion.fr`
  - `https://rust.fmotion.fr`
- It forwards (“proxies”) each subdomain to the right container/port.

Simple flow:

```text
Browser → DNS → VPS → Nginx (HTTPS) → Docker container → App
```

---

## 6) Handy “where am I?” commands

```bash
pwd        # prints current folder
ls         # list files in current folder
cd /       # go to filesystem root
cd /var/www
```

If you want a quick snapshot of the server’s “top level”:
```bash
ls /
```

---

## 7) Rebooting the server (and what “restart required” means)

If you see:

```text
*** System restart required ***
```

It usually means Ubuntu installed important updates (often kernel/security updates) that only fully apply after a reboot.

### When to reboot
- Reboot when you can tolerate 1–2 minutes of downtime.
- During reboot, your website/apps will be temporarily offline.

### How to reboot
```bash
sudo reboot
```

### After reboot (quick checks)
```bash
systemctl status nginx
docker ps
```

If your Docker apps aren't running yet:
```bash
cd /var/www/storyboard
docker compose up -d
```

---

## 8) Syncthing on a headless VPS (safe + simple)

Goal: sync project data between your PC and the VPS automatically, without exposing Syncthing's admin UI to the public internet.

### Recommended setup
- Run Syncthing in Docker on the VPS.
- Bind the admin UI to `127.0.0.1:8384` (localhost only).
- Access the UI from your PC via an SSH tunnel.

### VPS: add Syncthing to `docker-compose.yml`
In your deployed folder (example: `/var/www/storyboard`), edit `docker-compose.yml` and add this service:

```yaml
  syncthing:
    image: syncthing/syncthing:latest
    container_name: syncthing
    restart: unless-stopped
    volumes:
      - /var/www/syncthing:/var/syncthing
      - /var/www/Storyboard_Projects:/data/Storyboard_Projects
    ports:
      - "127.0.0.1:8384:8384"   # admin UI (local only)
      - "22000:22000/tcp"       # sync
      - "21027:21027/udp"       # discovery
```

Then start it:
```bash
cd /var/www/storyboard
docker compose up -d
```

### VPS: allow Syncthing ports in firewall (UFW)
```bash
ufw allow 22000/tcp
ufw allow 21027/udp
```

### PC: open the Syncthing UI via SSH tunnel
On your PC, run:
```powershell
ssh -L 8384:127.0.0.1:8384 root@46.62.220.149
```

Then open in your browser:
- `http://localhost:8384`

### What to sync
- VPS folder (already used by the app): `/var/www/Storyboard_Projects`
- Windows folder: choose any local folder (e.g. `C:\Users\frede\Storyboard_Projects`)

Tip: avoid editing the exact same file on both sides at the same time to prevent sync conflicts.

### If the app shows "old" data after syncing (Syncthing conflict files)
If Syncthing detects the same file was edited on both devices, it may keep the original file and create a copy like:
- `storyboard-data.sync-conflict-YYYYMMDD-...json`

The Storyboard app reads `storyboard-data.json`, so if the "new" content ended up in a sync-conflict file, the app will still show the older data.

Quick way to fix:
1) Compare which file contains the correct content.
2) Backup the current file.
3) Replace `storyboard-data.json` with the correct one.

---

## 9) Git: “stash” and “reset --hard” (why pulls get blocked)

If you edit a tracked file directly on the VPS (example: `docker-compose.yml`) and then run `git pull`, Git can refuse because pulling would overwrite your local edits.

### `git stash` (temporary drawer)
Stash is “put my local changes in a drawer for a moment”:
- `git stash push -m "message"` saves your uncommitted changes away.
- `git pull` updates the repo.
- `git stash pop` re-applies your changes on top.

### `git reset --hard HEAD` (throw away local edits)
This forces the folder back to the last committed state:
- It **deletes uncommitted changes** to tracked files.
- Use it only when you’re sure you don’t need your local edits anymore.

---

## 10) Avoiding GitHub password prompts on the VPS (SSH deploy key)

If you cloned using HTTPS, GitHub will prompt for a token/password on `git pull`.
For servers, it’s common to switch to SSH using a **Deploy Key** so pulls don’t prompt.

High-level steps:
1) Generate an SSH key on the VPS.
2) Add the public key to GitHub as a Deploy Key (usually **read-only** on servers).
3) Switch the repo remote to the SSH URL (`git@github.com:...`).

We can do this later when you want the VPS to pull without prompting.
