# Storyboard Tool

Visual storyboard canvas for AI-assisted video production.

## Development

```powershell
npm install
npm run dev
```

The local server uses port `3765` by default:

```text
http://127.0.0.1:3765
```

## Electron

```powershell
npm run electron:dev
```

Build packaged desktop artifacts only at release checkpoints:

```powershell
npm run electron:build:win
```

## Openclaw LAN API

For agent testing from another trusted device or Tailscale peer:

```powershell
$env:AGENT_LAN_MODE='true'
$env:AGENT_API_TOKEN='<long-token>'
$env:STORYBOARD_HOST='0.0.0.0'
npm run dev
```

Then configure Openclaw with:

```text
STORYBOARD_API_BASE_URL=http://<pc-lan-or-tailscale-ip>:3765
STORYBOARD_AGENT_TOKEN=<same-token>
```

Do not expose port `3765` directly to the public internet. Use a trusted LAN or Tailscale-style private network.

## Checks

```powershell
npm run check
```
