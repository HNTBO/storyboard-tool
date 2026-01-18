---
tags: [tech, ai, claude, gemini, beads, workflow, cost-optimization]
created: 2026-01-10
description: AI subscription strategies, usage limits, and Beads for multi-model workflows
---

# AI Subscriptions & Beads

Guide to optimizing AI coding assistant costs through smart subscription choices and **Beads** for persistent memory across sessions and models.

## Claude Pricing Breakdown

### Plans Compared (January 2026)

| Plan | Price/mo | Usage Multiplier | Cost per "Pro Unit" |
|------|----------|------------------|---------------------|
| **Pro** | €18 (monthly) / €15 (annual) | 1x | €18 |
| **Max 5x** | €90 | 5x | €18 (no discount) |
| **Max 20x** | €180 | 20x | **€9** (50% discount) |

> [!IMPORTANT]
> The €15 annual rate vs €18 monthly explains the "5×15≠90" confusion. Max pricing is based on the monthly rate.

### Key Insight

- **Max 5x** = More capacity, same unit price (convenience tier)
- **Max 20x** = Actual volume discount (power user tier)

## Real-World Usage Limits

### How Limits Work

- Measured in **tokens**, not messages
- Resets on a **5-hour rolling window**
- **Weekly limits** also exist (added late 2025)
- Different models consume limits differently

### Approximate Limits per 5 Hours

| Plan | Short Messages | Claude Code Tokens |
|------|---------------|-------------------|
| Pro | ~45 messages | ~44,000 tokens |
| Max 5x | ~225 messages | ~88,000 tokens |
| Max 20x | ~900 messages | ~220,000 tokens |

### What Burns Tokens Fast

- **Opus models** — Much heavier than Sonnet
- **Long conversations** — Entire history resent each turn
- **Attached files** — Count toward token usage
- **Claude Code** — Stateless; resends full context per request

> [!TIP]
> Start new chats for fresh contexts. Summarize long discussions before continuing.

### Real User Experiences

Reddit/community consensus:
- Pro limits can hit after **8-10 complex messages**
- Max 5x users report using only **~50% of limits** with heavy use
- Difference between Pro and Max feels "**enormous, not just 5x**"

## Multi-Subscription Strategies

### Option A: Multiple Pro Accounts

| Setup | Monthly Cost | Pros | Cons |
|-------|-------------|------|------|
| 2× Claude Pro | ~€36 | 2x limits, can run parallel | Account switching |
| 3× Claude Pro | ~€54 | 3x limits | More switching overhead |

### Option B: Claude Pro + Gemini Pro

| Setup | Monthly Cost | Pros | Cons |
|-------|-------------|------|------|
| Claude Pro + Gemini | ~€36-40 | Different models, redundancy | Context handoff needed |

### Option C: Single Max Plan

| Setup | Monthly Cost | Pros | Cons |
|-------|-------------|------|------|
| Max 5x | €90 | No switching, generous limits | No discount per unit |
| Max 20x | €180 | Best value/token, no interruptions | High upfront cost |

## Beads: Multi-Model Memory

**Beads** is a Git-backed issue tracker that gives AI agents **persistent memory** across sessions. Created by Steve Yegge.

### The Problem Beads Solves

AI agents have "50 First Dates" syndrome:
- Context lost between sessions
- Must re-explain project every time
- No structured task tracking
- Switching models = starting over

### How Beads Works

```
PROJECT/
├── .beads/
│   └── issues.jsonl     ← Git-versioned task database
├── AGENTS.md            ← AI instructions (includes Beads usage)
└── your-code/
```

The AI agent:
1. Queries Beads for task status
2. Works on highest-priority unblocked task
3. Updates Beads with progress
4. "Lands the plane" at session end
5. Next session (any model) picks up where left off

### Why Beads Enables Multi-Model Workflows

| Without Beads | With Beads |
|--------------|------------|
| Context trapped in one session | Context stored in Git |
| Switching models = re-explain everything | Any model reads same Beads database |
| Hit rate limit = wait or lose context | Hit limit → switch model → continue |
| No task structure | Dependency-aware task graph |

## Beads CLI Commands

### Installation (Windows 11)

**Prerequisites:** [Go 1.24+](https://go.dev/dl/) installed

```powershell
# Install via Go (cross-platform)
go install github.com/steveyegge/beads/cmd/bd@latest

# Verify installation
bd version
```

If `bd` isn't found, add Go's bin folder to your PATH:
```powershell
$env:PATH += ";$env:USERPROFILE\go\bin"
```

### Project Setup

```powershell
# Initialize Beads in your project (must be a Git repo)
cd your-project
bd init

# Fix any setup issues
bd doctor --fix

# Set up sync branch for multi-machine use
bd migrate sync beads-sync

# Commit and push Beads files
git add .
git commit -m "Initialize Beads"
git push
```

> [!NOTE]
> Beads creates an `AGENTS.md` file with workflow instructions that any AI agent can read.

### Core Commands

```bash
# List tasks ready to work on (no blockers)
bd ready

# Create a new task
bd create "Implement user authentication" -p 0

# Update task status
bd update <id> --status in_progress
bd update <id> --status done

# View task details
bd show <id>

# Add dependency (child blocked by parent)
bd dep add <child-id> <parent-id>
```

### "Landing the Plane" Checklist

Mandatory session-end hygiene:

1. ✅ Update all Beads issues with progress
2. ✅ File new issues for remaining work
3. ✅ Run tests and linters
4. ✅ Remove debugging code
5. ✅ `git push` (session NOT complete until pushed)
6. ✅ Generate prompt for next session

> [!WARNING]
> Work is not "landed" until `git push` succeeds. Unpushed work causes conflicts in multi-agent setups.

## CLI vs MCP Integration

Beads can work two ways:

### Option 1: CLI Only (Recommended)

```markdown
# In AGENTS.md or CLAUDE.md:
Use `bd` CLI for all task tracking.
Run `bd ready` at session start.
```

| Pros | Cons |
|------|------|
| ✅ Minimal token overhead | Manual setup in instructions |
| ✅ Works with any model | |
| ✅ Offline capable | |
| ✅ No MCP dependencies | |

### Option 2: MCP Server

```bash
pip install beads-mcp
```

| Pros | Cons |
|------|------|
| Structured integration | ⚠️ Adds token overhead (tool definitions) |
| Works with MCP-native tools | Requires MCP-compatible client |

> [!TIP]
> For multi-model workflows focused on saving tokens, **use CLI only**. Skip MCP.

## Recommended Setup

### For Cost-Conscious Multi-Model Use

```
┌─────────────────────────────────────────┐
│ Claude Pro + Gemini Pro (~€36-40/mo)    │
│         ↓           ↓                   │
│     Both query same Beads database      │
│         ↓           ↓                   │
│     Switch freely without losing        │
│     context or task state               │
└─────────────────────────────────────────┘
```

### CLAUDE.md Template for Beads

```markdown
## Task Management

Use `bd` CLI for all task tracking. Do NOT use internal TODO lists.

### Session Start
1. Run `bd ready` to see available tasks
2. Pick highest priority unblocked task
3. Run `bd update <id> --status in_progress`

### Session End ("Land the Plane")
1. Update Beads issues with progress
2. File new issues for remaining work  
3. Run tests
4. `git push`
5. Create issue for next priority work
```

## Decision Matrix

| Your Situation | Recommended Approach |
|----------------|---------------------|
| Occasional use, light coding | Claude Pro (€18/mo) |
| Heavy daily use, one model | Max 5x (€90/mo) |
| Power user, max value | Max 20x (€180/mo) |
| Cost-conscious, multi-day projects | Pro + Beads + model switching |
| Want redundancy across providers | Claude Pro + Gemini Pro + Beads |

## Related

- [[git]] — Version control (Beads uses Git for storage)
- [Beads GitHub](https://github.com/steveyegge/beads)
- [AGENTS.md Spec](https://agents.md)
