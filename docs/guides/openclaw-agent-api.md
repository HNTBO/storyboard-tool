---
tags: [guide, api, openclaw, lan]
created: 2026-05-06
description: Configure the Storyboard Tool LAN API for Openclaw on the Mac Mini
---

# Openclaw Agent API

Use this guide when Openclaw runs on the Mac Mini and the Storyboard Tool, project data, and media live on the main PC.

Openclaw should call the Storyboard Tool API. It should not edit project JSON or media folders directly.

## Main PC Setup

Choose a strong shared token and start the app server in LAN mode:

```powershell
$env:AGENT_LAN_MODE='true'
$env:AGENT_API_TOKEN='<strong-token>'
$env:STORYBOARD_HOST='0.0.0.0'
npm run dev
```

Find the PC LAN IP:

```powershell
ipconfig
```

Use the IPv4 address on the active network adapter, for example `192.168.1.42`.

## Mac Mini / Openclaw Setup

Configure the Openclaw skill/client with:

```bash
export STORYBOARD_API_BASE_URL=http://<pc-lan-ip>:3000
export STORYBOARD_AGENT_TOKEN=<same-token>
```

Example:

```bash
export STORYBOARD_API_BASE_URL=http://192.168.1.42:3000
export STORYBOARD_AGENT_TOKEN='<strong-token>'
```

## Skill Location

The initial vanilla skill scaffold lives at:

```text
openclaw-skills/storyboard-tool-api/
```

Share it with the skill CLI once the Openclaw environment is ready.

## Smoke Tests

From the Mac Mini, run:

```bash
node openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs health
node openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs project
```

Expected result:

- `health` returns `ok: true`.
- `project` returns the active project, storyboard data, and character/location/object collections.

## Mac Mini Test Walkthrough

Use this walkthrough to verify the real Openclaw setup. These tests prove that the Mac Mini can reach the Storyboard Tool API on the main PC and that Openclaw can use the skill.

### What This Tests

1. The Storyboard Tool runs on the main PC.
2. The API is reachable from the Mac Mini over the LAN.
3. The Openclaw skill can authenticate with the API.
4. Openclaw can inspect the active project.
5. Optionally, Openclaw can test a dry-run reorder without changing data.

### Step 1: Start The API On The Main PC

Open PowerShell in:

```powershell
C:\Users\frede\Documents\dev\Castlevania\Storyboard_Tool
```

Choose a long private token and start the server in LAN mode:

```powershell
$env:AGENT_LAN_MODE='true'
$env:AGENT_API_TOKEN='change-this-to-a-long-private-token'
$env:STORYBOARD_HOST='0.0.0.0'
npm run dev
```

Leave that terminal open.

If Windows Firewall asks whether to allow Node.js, allow it on the trusted private network only.

Find the PC LAN IP:

```powershell
ipconfig
```

Look for the active network adapter and copy the `IPv4 Address`, for example:

```text
192.168.1.42
```

### Step 2: Install The Skill On The Mac Mini

Install or share the vanilla skill with the skill CLI from this folder:

```text
openclaw-skills/storyboard-tool-api
```

If the skill CLI expects a local Mac path, copy the folder to the Mac Mini first, then install it from there.

### Step 3: Configure The Mac Mini Environment

On the Mac Mini, set:

```bash
export STORYBOARD_API_BASE_URL=http://192.168.1.42:3000
export STORYBOARD_AGENT_TOKEN='change-this-to-a-long-private-token'
```

Replace `192.168.1.42` with the PC LAN IP.

The token must exactly match `AGENT_API_TOKEN` from the PC.

### Step 4: Test Basic Connectivity

From the Mac Mini terminal, inside the skill folder, run:

```bash
node scripts/storyboard-api-client.mjs health
```

Expected result:

```json
{
  "ok": true,
  "data": {
    "app": "Storyboard Tool",
    "activeProject": "...",
    "projectsDir": "...",
    "lanMode": true,
    "host": "0.0.0.0"
  }
}
```

If this works, the Mac Mini can reach the PC-hosted API.

### Step 5: Test Project Inspection

Run:

```bash
node scripts/storyboard-api-client.mjs project
```

Expected result:

```json
{
  "ok": true,
  "data": {
    "project": "...",
    "projectDir": "...",
    "storyboard": {
      "version": 1,
      "gridConfig": {},
      "cards": []
    },
    "entities": {
      "characters": {},
      "locations": {},
      "objects": {}
    }
  }
}
```

The important checks are:

- `ok` is `true`
- `project` is the active project
- `storyboard.cards` exists
- `characters`, `locations`, and `objects` exist

### Step 6: Ask Openclaw To Probe The API

Once the skill is installed, ask Openclaw:

```text
Use the Storyboard Tool API skill to check whether you can reach the Storyboard Tool API. First call the health endpoint, then inspect the active project. Do not mutate anything.
```

Expected behavior:

- Openclaw uses the Storyboard Tool API skill.
- It reports the active project name.
- It summarizes how many storyboard cards, characters, locations, and objects it sees.
- It does not edit anything.

### Step 7: Optional Dry-Run Reorder Test

Only do this after the read tests work.

Ask Openclaw:

```text
Use the Storyboard Tool API skill to test a dry-run storyboard reorder. Do not write changes. Inspect the active project first, pick two storyboard card IDs, and call the reorder endpoint with metadata.dryRun set to true.
```

Expected behavior:

- Openclaw calls the project endpoint first.
- Openclaw calls reorder with `dryRun: true`.
- Openclaw reports success.
- The app data does not actually change.

### Results To Report Back

Report whether each test passed:

1. Mac Mini terminal: `health` command works.
2. Mac Mini terminal: `project` command works.
3. Openclaw can use the installed skill to probe health.
4. Openclaw can inspect the active project.
5. Optional: Openclaw can do a dry-run reorder.

### Troubleshooting

`ECONNREFUSED`:

- PC server is not running.
- Wrong PC IP.
- Wrong port.
- Windows Firewall blocked Node.js.

`401`:

- Token mismatch.
- `STORYBOARD_AGENT_TOKEN` on the Mac Mini does not match `AGENT_API_TOKEN` on the PC.

`503 AGENT_API_TOKEN_REQUIRED`:

- PC server was started without `AGENT_API_TOKEN`.

`404`:

- Wrong base URL.
- Wrong route.

Openclaw does not use the skill:

- Skill install/share did not work.
- The skill is not available to Openclaw.
- The prompt did not clearly ask for the Storyboard Tool API skill.

## Implemented Endpoints

### Health

```http
GET /api/agent/health
Authorization: Bearer <token>
```

### Active Project Snapshot

```http
GET /api/agent/project
Authorization: Bearer <token>
```

### Reorder Storyboard Cards

```http
POST /api/agent/storyboard/cards/reorder
Authorization: Bearer <token>
Content-Type: application/json
```

Example body:

```json
{
  "positions": [
    { "id": "aaaaaaaa", "gridPosition": 2 },
    { "id": "bbbbbbbb", "gridPosition": 1 }
  ],
  "metadata": {
    "source": "openclaw",
    "dryRun": false
  }
}
```

Use `dryRun: true` to validate without writing.

## Security Notes

- LAN mode is explicit.
- Agent API calls require a token.
- Write endpoints must never be exposed without token authentication.
- If Windows Firewall prompts when the server first binds to the LAN, allow access only on the trusted private network.
- Do not port-forward this API to the public internet.
