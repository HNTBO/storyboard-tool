---
name: storyboard-tool-api
description: Use this skill whenever Openclaw needs to inspect or modify the Storyboard Tool project over the LAN API. This includes prompting workflows, storyboard updates, shot prompt changes, character/location/object updates, media import requests, or any task where Openclaw should make the same data changes the UI would make.
---

# Storyboard Tool API

Use this skill to communicate with the Storyboard Tool running on the main PC from Openclaw on the Mac Mini.

The Storyboard Tool owns the project JSON and media folders. Do not edit those files directly from Openclaw. Call the API so the app can validate requests, preserve file-write locking, and produce the same data result as the UI.

## Configuration

Set these values in the Openclaw environment or local skill configuration:

```bash
STORYBOARD_API_BASE_URL=http://<pc-lan-ip>:3000
STORYBOARD_AGENT_TOKEN=<token configured on the PC>
```

The PC app must run with matching LAN settings:

```powershell
$env:AGENT_LAN_MODE='true'
$env:AGENT_API_TOKEN='<same token>'
$env:STORYBOARD_HOST='0.0.0.0'
npm run dev
```

Use the PC's actual LAN IP in `STORYBOARD_API_BASE_URL`, for example `http://192.168.1.42:3000`.

## Available Helper

Use the bundled Node client for deterministic calls:

```bash
node scripts/storyboard-api-client.mjs health
node scripts/storyboard-api-client.mjs project
node scripts/storyboard-api-client.mjs reorder-storyboard reorder.json
```

The client sends the token as a Bearer token and prints JSON.

## Current API

### Health

```http
GET /api/agent/health
Authorization: Bearer <token>
```

Use this first to verify the Mac Mini can reach the PC-hosted app.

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
- Include enough context in mutation requests for audit logs once mutation endpoints exist.
- If an API call fails, report the structured error code and message rather than retrying blindly.

## Mutation Roadmap

The first implemented endpoints are read-only. As the Storyboard Tool API grows, add helper commands for:

- creating storyboard cards
- updating shot title, prompt, and notes
- reordering storyboard cards
- creating/updating characters, locations, and objects
- importing media into the PC-owned asset pool
- dry-run validation for risky changes

When new endpoints are added, update this skill and the bundled client in the same change.
