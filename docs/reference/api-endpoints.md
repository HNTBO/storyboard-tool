---
tags: [reference, api, backend]
created: 2026-01-08
description: Quick reference of all API endpoints
---

# API Endpoints

Quick reference for all API routes in `server.js`.

---

## Authentication

- `/api/config` and `/api/share/*` are public.
- `/api/agent/*` uses paired-agent token auth.
- Main app `/api/*` routes use Clerk browser auth when Clerk is configured. Paired agents can also call these routes with `Authorization: Bearer <token>` or `X-Agent-Api-Token`.

---

## Config

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/config` | Get Clerk publishable key |

---

## Projects

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/projects` | List all projects |
| POST | `/api/projects` | Create new project |
| PUT | `/api/projects/active` | Set active project |
| PUT | `/api/projects/:name` | Rename project |
| DELETE | `/api/projects/:name` | Delete project |

---

## Storyboard

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/storyboard` | Get storyboard data (cards, config) |
| PUT | `/api/storyboard` | Update storyboard (reorder, config) |

---

## Shots

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/shots/:id` | Get shot details |
| POST | `/api/shots` | Create new shot |
| DELETE | `/api/shots/:id` | Delete shot and close its grid slot by default (`keepSlot=true` preserves the slot) |
| PUT | `/api/shots/:id/title` | Update shot title |
| PUT | `/api/shots/:id/notes` | Update shot notes |
| PUT | `/api/shots/:id/prompts` | Update shot prompts |
| PUT | `/api/shots/:id/thumbnail` | Set thumbnail |
| GET | `/api/shots/:id/thumbnail-candidates` | Get available images for thumbnail |
| POST | `/api/shots/:id/upload/:type` | Upload images/videos (`type` = images\|videos) |

---

## Versions (Per Shot)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/shots/:id/versions` | Create new version |
| DELETE | `/api/shots/:id/versions/:version` | Delete version |
| GET | `/api/shots/:id/versions/:version/prompt/:type` | Get version prompt |
| POST | `/api/shots/:id/versions/:version/prompt/:type` | Save version prompt |
| POST | `/api/shots/:id/versions/:version/upload/:mediaType` | Upload to specific version |
| DELETE | `/api/shots/:id/versions/:version/media/:type` | Delete version media |

---

## Characters

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/characters` | List all characters |
| POST | `/api/characters` | Create character |
| GET | `/api/characters/:id` | Get character details |
| PUT | `/api/characters/:id` | Update character (name) |
| DELETE | `/api/characters/:id` | Delete character |
| PUT | `/api/characters/:id/description` | Update description |
| POST | `/api/characters/:id/upload/images` | Upload reference images |
| PUT | `/api/characters/reorder` | Reorder characters |

---

## Locations

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/locations` | List all locations |
| POST | `/api/locations` | Create location |
| GET | `/api/locations/:id` | Get location details |
| PUT | `/api/locations/:id` | Update location (name) |
| DELETE | `/api/locations/:id` | Delete location |
| PUT | `/api/locations/:id/description` | Update description |
| POST | `/api/locations/:id/upload/images` | Upload reference images |
| PUT | `/api/locations/reorder` | Reorder locations |

---

## Objects

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/objects` | List all objects |
| POST | `/api/objects` | Create object |
| GET | `/api/objects/:id` | Get object details |
| PUT | `/api/objects/:id` | Update object (name) |
| DELETE | `/api/objects/:id` | Delete object |
| PUT | `/api/objects/:id/description` | Update description |
| POST | `/api/objects/:id/upload/images` | Upload reference images |
| PUT | `/api/objects/reorder` | Reorder objects |

---

## Snapshots

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/snapshots` | List all snapshots |
| POST | `/api/snapshots` | Create snapshot |
| GET | `/api/snapshots/:id` | Get snapshot data |
| POST | `/api/snapshots/:id/restore` | Restore snapshot |
| DELETE | `/api/snapshots/:id` | Delete snapshot |

---

## Shares (Protected)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/shares` | List share tokens |
| POST | `/api/shares` | Create share link |
| DELETE | `/api/shares/:token` | Revoke share link |

---

## Share (Public - Read Only)

These routes work without authentication for share link viewers:

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/share/:token` | Validate token, get project info |
| GET | `/api/share/:token/storyboard` | Get storyboard (read-only) |
| GET | `/api/share/:token/shots/:id` | Get shot details (read-only) |
| GET | `/api/share/:token/characters` | Get characters (read-only) |
| GET | `/api/share/:token/locations` | Get locations (read-only) |
| GET | `/api/share/:token/objects` | Get objects (read-only) |

---

## Agent API

These routes use paired-agent token authentication instead of Clerk browser auth:

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/agent/pair` | Pair an agent with a short-lived pairing code |
| GET | `/api/agent/skill/storyboard-tool-api.zip` | Download the matching agent skill bundle |
| GET | `/api/agent/health` | Check agent API health and active project |
| GET | `/api/agent/project` | Get active project snapshot |
| POST | `/api/agent/storyboard/cards/reorder` | Reorder storyboard cards, with optional dry-run |
