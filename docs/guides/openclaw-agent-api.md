---
tags: [guide, api, openclaw, lan]
created: 2026-05-06
description: Configure the Storyboard Tool LAN API for Openclaw on the Mac Mini
---

# Openclaw Agent API

Use this guide when Openclaw runs on the Mac Mini and the Storyboard Tool, project data, and media live on the main PC.

Openclaw should call the Storyboard Tool API. It should not edit project JSON or media folders directly.

## Main PC Setup

Open the Electron app and select the project. In Settings, open **Agents**, enable **Allow Local Network Agents**, then click **Connect Agent**.

The Electron launcher stores agent API configuration in its per-user desktop config:

```text
%APPDATA%\Storyboard Tool\desktop-config.json
```

It stores paired agents as token hashes. The real token is returned to the agent during pairing and is not shown in the config file.

Find the PC LAN IP:

```powershell
ipconfig
```

Use the IPv4 address on the active network adapter, for example `192.168.1.42`.

For development runs without Electron, set the same values manually before `npm run dev`:

```powershell
$env:AGENT_LAN_MODE='true'
$env:AGENT_API_TOKEN='<strong-token>'
$env:STORYBOARD_HOST='0.0.0.0'
npm run dev
```

## Mac Mini / Openclaw Setup

Configure the Openclaw skill/client with:

```bash
export STORYBOARD_API_BASE_URL=http://<pc-lan-ip>:3765
```

Example:

```bash
export STORYBOARD_API_BASE_URL=http://192.168.1.42:3765
node scripts/storyboard-api-client.mjs pair ABCD-EFGH Alicate --type OpenClaw
export STORYBOARD_AGENT_TOKEN='<token-returned-by-pair-command>'
```

Use the friendly agent name as the display name and keep `OpenClaw` as the agent type. The token should be saved in the agent's local environment or config, not posted back into chat.

## Skill Location

The project-local source copy of the skill lives at:

```text
openclaw-skills/storyboard-tool-api/
```

Pairing responses also include a protected skill zip URL and SHA-256 hash. The agent should tell the user the matching skill bundle is available, ask before installing or replacing a local skill, then verify the hash before installation.

## Smoke Tests

From the Mac Mini, run:

```bash
node openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs pair ABCD-EFGH Alicate --type OpenClaw
node openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs health
node openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs project
node openclaw-skills/storyboard-tool-api/scripts/storyboard-api-client.mjs api GET /api/storyboard
```

Expected result:

- `pair` returns a token once.
- `health` returns `ok: true`.
- `project` returns the active project, storyboard data, and character/location/object collections.

## Mac Mini Test Walkthrough

Use this walkthrough to verify the real Openclaw setup. These tests prove that the Mac Mini can reach the Storyboard Tool API on the main PC and that Openclaw can use the skill.

### What This Tests

1. The Storyboard Tool runs on the main PC.
2. The API is reachable from the Mac Mini over the LAN.
3. Openclaw can pair with a short-lived code.
4. The Openclaw skill can authenticate with the paired token.
5. Openclaw can inspect the active project.
6. Optionally, Openclaw can test a dry-run reorder without changing data.

### Step 1: Start The API On The Main PC

Open the Storyboard Tool Electron app and select the project.

In Settings > Agents:

1. Enable **Allow Local Network Agents**.
2. Click **Connect Agent**.
3. Keep the pairing code visible until the Mac Mini pairs.

If Windows Firewall asks whether to allow Storyboard Tool, allow it on the trusted private network only.

Find the PC LAN IP:

```powershell
ipconfig
```

Look for the active network adapter and copy the `IPv4 Address`, for example:

```text
192.168.1.42
```

If you are running the server directly with `npm run dev` instead of Electron, set `AGENT_LAN_MODE`, `STORYBOARD_HOST`, and `AGENT_API_TOKEN` manually before starting the server.

### Step 2: Install The Skill On The Mac Mini

Install or share the vanilla skill with the skill CLI from this folder:

```text
openclaw-skills/storyboard-tool-api
```

If the skill CLI expects a local Mac path, copy the folder to the Mac Mini first, then install it from there.

### Step 3: Configure The Mac Mini Environment

On the Mac Mini, set:

```bash
export STORYBOARD_API_BASE_URL=http://192.168.1.42:3765
```

Replace `192.168.1.42` with the PC LAN IP.

Pair while the Storyboard Tool code is visible:

```bash
node scripts/storyboard-api-client.mjs pair ABCD-EFGH Alicate --type OpenClaw
```

Save the returned token:

```bash
export STORYBOARD_AGENT_TOKEN='<token-returned-by-pair-command>'
```

The pairing response also includes a protected skill archive URL, SHA-256 hash, and install guidance:

```json
{
  "skill": {
    "name": "storyboard-tool-api",
    "filename": "storyboard-tool-api.zip",
    "archiveUrl": "http://192.168.1.42:3765/api/agent/skill/storyboard-tool-api.zip",
    "sha256": "...",
    "installRecommended": true,
    "requiresUserConfirmation": true
  }
}
```

Agents should tell the user the skill bundle was provided, ask for confirmation before replacing a local skill, then download the archive with the paired token, compute SHA-256 locally, and install it only if the hash matches.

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
    "agentApiEnabled": true,
    "lanMode": true,
    "host": "0.0.0.0",
    "agent": {
      "id": "...",
      "name": "Alicate",
      "type": "OpenClaw"
    }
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

1. Mac Mini terminal: `pair` command returns a token.
2. Mac Mini terminal: `health` command works.
3. Mac Mini terminal: `project` command works.
4. Openclaw can use the installed skill to probe health.
5. Openclaw can inspect the active project.
6. Optional: Openclaw can do a dry-run reorder.

### Troubleshooting

`ECONNREFUSED`:

- PC server is not running.
- Wrong PC IP.
- Wrong port.
- Windows Firewall blocked Storyboard Tool.

`401`:

- `STORYBOARD_AGENT_TOKEN` on the Mac Mini does not match any active paired-agent hash on the PC.
- The agent may still be holding an older persistent token after a new pairing.
- Pair again, then save the newly returned token in the agent's local environment or config.

`410 AGENT_PAIRING_EXPIRED`:

- Start a new pairing code in Settings > Agents.

`503 AGENT_API_DISABLED`:

- Enable **Allow Local Network Agents** in Settings > Agents.

`503 AGENT_PAIRING_UNAVAILABLE`:

- The server is running without the Electron desktop config. Use Electron for pairing, or use manual `AGENT_API_TOKEN` setup in development.

`404`:

- Wrong base URL.
- Wrong route.

Openclaw does not use the skill:

- Skill install/share did not work.
- The skill is not available to Openclaw.
- The prompt did not clearly ask for the Storyboard Tool API skill.

## Implemented Endpoints

Paired agent tokens authenticate both API surfaces:

- `/api/agent/*` is the agent-specific surface for pairing, health checks, project snapshots, skill bundle download, and dry-run storyboard reorder.
- The main app `/api/*` routes accept the same paired token as `Authorization: Bearer <token>` or `X-Agent-Api-Token`, so agents can use the same validated handlers as the UI for shots, prompts, media, characters, locations, objects, shares, snapshots, and projects.

Use the bundled generic client form for main app routes:

```bash
node scripts/storyboard-api-client.mjs api GET /api/storyboard
node scripts/storyboard-api-client.mjs api POST /api/shots create-shot.json
node scripts/storyboard-api-client.mjs api PUT /api/shots/<id>/title update-title.json
```

### Pair Agent

```http
POST /api/agent/pair
Content-Type: application/json
```

```json
{
  "code": "ABCD-EFGH",
  "name": "Alicate",
  "type": "OpenClaw"
}
```

Returns a token once when the short-lived pairing code is valid. The response also includes `apiBaseUrl`, the paired agent display name/type, and `skill.archiveUrl`/`skill.sha256` plus install guidance for downloading and verifying the matching skill bundle.

### Skill Bundle

```http
GET /api/agent/skill/storyboard-tool-api.zip
Authorization: Bearer <token>
```

Returns the project-local Storyboard Tool API skill as a zip archive. The response includes `X-Skill-SHA256`, and the same hash is included in the pairing response.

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
