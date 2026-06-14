---
name: storyboard-tool-api
description: Use this skill whenever Openclaw needs to inspect or modify the Storyboard Tool project over the LAN API. This includes prompting workflows, storyboard updates, shot prompt changes, character/location/object updates, media import requests, or any task where Openclaw should make the same data changes the UI would make.
---

# Storyboard Tool API

Use this skill to communicate with the Storyboard Tool running on the main PC from Openclaw on the Mac Mini.

The Storyboard Tool owns the project JSON and media folders. Do not edit those files directly from Openclaw. Call the API so the app can validate requests, preserve file-write locking, and produce the same data result as the UI.

## Configuration

Set the API URL in the Openclaw environment or local skill configuration:

```bash
STORYBOARD_API_BASE_URL=http://<pc-lan-ip>:3765
```

Then pair Openclaw from the Storyboard Tool desktop app:

```bash
node scripts/storyboard-api-client.mjs pair <pairing-code> <display-name> --type OpenClaw
```

Use the agent's friendly display name when one exists, for example `Alicate`, and keep `--type OpenClaw` as the connector type.

The pair command returns a long-lived `token`. Save it as `STORYBOARD_AGENT_TOKEN`; do not paste the token back into chat.
It also returns a protected skill archive URL, SHA-256 hash, and install guidance so the agent can offer to download the matching Storyboard Tool skill bundle, verify it, and install or replace the local skill only after the user confirms.

Use the PC's actual LAN or Tailscale IP in `STORYBOARD_API_BASE_URL`, for example `http://192.168.1.42:3765`.

## Available Helper

Use the bundled Node client for deterministic calls:

```bash
node scripts/storyboard-api-client.mjs pair ABCD-EFGH Alicate --type OpenClaw
node scripts/storyboard-api-client.mjs health
node scripts/storyboard-api-client.mjs project
node scripts/storyboard-api-client.mjs reorder-storyboard reorder.json
node scripts/storyboard-api-client.mjs api GET /api/storyboard
node scripts/storyboard-api-client.mjs api POST /api/shots create-shot.json
```

The client sends the token as a Bearer token and prints JSON.

## Current API

Paired agent tokens work on both API surfaces:

- `/api/agent/*` provides agent-specific pairing, health, project snapshot, skill download, and dry-run reorder helpers with structured `ok/data/error` responses.
- The main app `/api/*` routes accept the same paired token as `Authorization: Bearer <token>` or `X-Agent-Api-Token`. Use these routes for the same validated operations the UI performs, including creating/updating shots, prompts, characters, locations, objects, media, shares, snapshots, and project data.

Prefer the main app route when it already does exactly what the UI does. Prefer `/api/agent/*` when you need an agent-specific response shape, dry-run support, or pairing/skill-management behavior.

### Health

```http
GET /api/agent/health
Authorization: Bearer <token>
```

Use this first to verify the Mac Mini can reach the PC-hosted app.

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

Use this only while Storyboard Tool settings shows an active pairing code. The response includes the agent token once, plus the matching skill bundle URL and hash.
After a successful pair, explicitly tell the user whether a skill bundle was included. Ask before installing or replacing a local skill, then verify the archive SHA-256 before installation.

### Skill Bundle

```http
GET /api/agent/skill/storyboard-tool-api.zip
Authorization: Bearer <token>
```

Download this URL from the pairing response, compute SHA-256 locally, and compare it to `skill.sha256` before installing.

### Active Project Snapshot

```http
GET /api/agent/project
Authorization: Bearer <token>
```

Returns the active project name, project folder, storyboard data, and character/location/object collections.

Use this before proposing mutations. The agent should inspect current state before changing data.

### Reorder Storyboard Cards

```http
POST /api/agent/storyboard/cards/reorder
Authorization: Bearer <token>
Content-Type: application/json
```

Use exact positions when empty slots matter:

```json
{
  "positions": [
    { "id": "shot-001", "gridPosition": 2 },
    { "id": "shot-002", "gridPosition": 1 }
  ],
  "metadata": {
    "source": "openclaw",
    "dryRun": false
  }
}
```

To test without writing:

```json
{
  "positions": [
    { "id": "shot-001", "gridPosition": 2 }
  ],
  "metadata": {
    "source": "openclaw",
    "dryRun": true
  }
}
```

## Operating Rules

- Prefer high-level API operations over raw file edits.
- Read current project state before mutations.
- Do not invent IDs when the API can create them.
- Do not assume the Mac Mini can resolve PC-local filesystem paths.
- Treat media as PC-owned; send import/update commands to the API instead of editing media folders directly.
- For risky reorder or bulk-edit changes, use a dry-run endpoint when one exists; otherwise inspect current state first and make the smallest API mutation needed.
- If an API call fails, report the structured error code and message rather than retrying blindly.
