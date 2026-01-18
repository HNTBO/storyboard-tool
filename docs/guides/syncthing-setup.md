---
tags: [guide, syncthing, vps, file-sync]
created: 2026-01-08
description: Setting up Syncthing for file synchronization
---

# Syncthing Setup

Syncthing synchronizes project data between your PC and the VPS automatically.

## Architecture

```
┌─────────────────┐         ┌─────────────────┐
│    Your PC      │◄───────►│      VPS        │
│                 │  sync   │                 │
│ C:\...\Projects │         │ /var/www/       │
│                 │         │ Storyboard_     │
│                 │         │ Projects        │
└─────────────────┘         └─────────────────┘
```

## VPS: Docker Configuration

In `/var/www/storyboard/docker-compose.yml`:

```yaml
syncthing:
  image: syncthing/syncthing:latest
  container_name: syncthing
  restart: unless-stopped
  volumes:
    - /var/www/syncthing:/var/syncthing
    - /var/www/Storyboard_Projects:/data/Storyboard_Projects
  ports:
    - "127.0.0.1:8384:8384"   # Admin UI (local only)
    - "22000:22000/tcp"       # Sync protocol
    - "21027:21027/udp"       # Discovery
```

## VPS: Firewall

```bash
ufw allow 22000/tcp
ufw allow 21027/udp
```

## Accessing Admin UI (SSH Tunnel)

Syncthing's UI is bound to localhost for security. Access it via SSH tunnel:

```bash
# WSL
sudo ssh -p 42345 -L 8386:127.0.0.1:8384 fred@46.62.220.149
```

```powershell
# PowerShell
ssh -p 42345 -L 8386:127.0.0.1:8384 fred@46.62.220.149
```

Then open in browser: `http://localhost:8386`

**Note:** If you run the tunnel from WSL, Windows browsers can't reach `localhost:8386` due to WSL2 networking. Use PowerShell for the tunnel, or access via WSL's IP (`hostname -I` in WSL, then `http://<wsl-ip>:8386` in Windows).

<details>
<summary>Legacy: root access (before security hardening)</summary>

```powershell
ssh -L 8384:127.0.0.1:8384 root@46.62.220.149
```

</details>

## Pairing Devices

1. Open Syncthing on both devices
2. On VPS, go to Actions → Show ID
3. On PC, click Add Remote Device and paste the ID
4. Accept the pairing request on VPS
5. Share the `Storyboard_Projects` folder between devices

## What to Sync

| VPS Path | PC Path |
|----------|---------|
| `/var/www/Storyboard_Projects` | `C:\Users\frede\Storyboard_Projects` |

## Handling Conflicts

If the same file is edited on both sides, Syncthing creates a conflict file:
- `storyboard-data.sync-conflict-YYYYMMDD-...json`

To fix:
1. Compare which file is correct
2. Delete the wrong one
3. Rename if needed to match original name

## Related

- [[vps-deployment]] — Overall VPS setup
- [[docker]] — Container configuration
