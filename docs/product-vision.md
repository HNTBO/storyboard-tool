# Product Vision: Storyboard Tool

*Document created: January 2026*
*Status: Early exploration*

---

## The Problem

AI video generation tools are **shot-focused, not film-focused**.

Current landscape:
- Generate an image → done
- Generate a video clip → done
- No continuity, no narrative structure, no production pipeline
- Process is scattered across multiple tools, browser tabs, chat windows
- Creative decisions are lost - impossible to document or reproduce
- No concept of "a film" - just isolated outputs

**The result**: AI filmmaking is messy, fragmented, and hard to scale beyond experiments.

---

## The Vision

**A production tool for AI filmmakers.**

Not another generation tool. A system that sits between "I have an idea" and "I have footage to edit."

> "Other tools help you generate images. We help you make films."

Core promise:
- Every creative decision is tracked
- Every iteration is saved
- Your process becomes reproducible, shareable, learnable

---

## Core Concept: Sessions

The key differentiator is the **Session** - a first-class object that captures the creative journey, not just the output.

**Sessions replace versions.** Instead of arbitrary folders (v01, v02...), sessions are meaningful work blocks with full context.

### Session Structure

```
Shot: "Castle Entrance"
│
├── Session 1: "Initial exploration"
│   ├── status: completed
│   └── events...
│
├── Session 2: "After director feedback"
│   ├── status: completed
│   └── events...
│
└── Session 3: (no subtitle yet)
    ├── status: active ← resumable
    └── events...
```

**Naming convention:**
- **Title**: inherited from shot (always "Castle Entrance")
- **Number**: auto-incremented (1, 2, 3...)
- **Subtitle**: optional, user-defined ("Initial exploration", "Darker mood", or blank)

**Display example:**
```
Castle Entrance — Session 3
"Darker mood, more fog"
[Active]
```

### Sessions are Resumable

Sessions can be interrupted and resumed. This reflects real creative work:
- Start working on a shot
- Get interrupted (meeting, end of day, feedback needed)
- Come back later and resume exactly where you left off
- Or start a new session if direction has changed

**New session triggers** (manual, with prompt):
- User explicitly clicks "New Session"
- If resuming after a long gap, system asks: "Continue Session 3, or start Session 4?"

### What a Session Contains (Events)

```
Session 3: "Darker mood, more fog"
│
├── Chat: "I want more fog rolling in..."
├── Prompt v1: "Gothic castle entrance, thick fog..."
├── Generation: 3 images
├── Note: "Better, but needs more shadow on left"
├── Chat: "Add shadow, keep the fog level"
├── Prompt v2: "Gothic castle, fog, deep shadows..."
├── Generation: 2 images
├── Selection: img_004 → "This one, but crop tighter"
├── External edit: Photoshop (cropped, color graded)
├── Import: edited version
├── Upscale: Magnific
├── Approval: final image → shot thumbnail
│
└── Result: Complete trail from idea to final asset
```

### Why Sessions Replace Versions

| Aspect | Versions (old) | Sessions (new) |
|--------|----------------|----------------|
| Why it exists | Manual decision | Natural work blocks |
| Contains | Files only | Process + files |
| Resumable | No (just a folder) | Yes (full context) |
| Traceable | No | Yes (every event logged) |
| Named | v01, v02... | "Castle - dark mood exploration" |

**Versions were a filing system. Sessions are a creative log.**

### Why Sessions Matter

| Benefit | Description |
|---------|-------------|
| **Reproducibility** | "How did I get this look?" - scroll back through the session |
| **Learning** | See what prompting strategies work for your style over time |
| **Collaboration** | Share your thinking process, not just outputs |
| **Data** | Aggregate insights across sessions to improve the product |

---

## Product Tiers

### Free Tier (Open Source, Electron)

Local-first desktop application for individual creators.

**Features:**
- Full storyboarding (shots, versions, grid organization)
- Character/location/object library for consistency
- Session tracking (local storage)
- Manual prompting workflow (copy/paste to external AI tools)
- Export to edit (file-based)

**Value proposition**: Professional organization for AI film projects, free forever.

### Paid Tier (Cloud)

Full production suite with integrated AI and collaboration.

**Additional features:**
- **Guided onboarding** - AI interview to establish style guide, universe, characters
- **Built-in generation** - API integrations (GPT Image, Veo, etc.)
- **Prompt templates** - Auto-inject style guide + character descriptions
- **Generation queue** - Batch processing, overnight renders, cost estimation
- **Collaboration** - Multi-user projects, comments, review workflows
- **Cloud sync** - Access from anywhere, share links for review
- **Model strategy** - Per-project AI model recommendations

**Value proposition**: End-to-end AI film production with your process captured.

---

## Data Model Evolution

### Current State (v1)

```
Project
├── Shots (grid position, status, thumbnail)
│   └── Versions (v01/, v02/...)
│       ├── Images (flat files)
│       └── Videos (flat files)
├── Characters
├── Locations
└── Objects
```

### Future State (v2) — Sessions Replace Versions

```
Project
├── Style Guide (generated during onboarding)
├── Universe/Lore
├── Model Strategy
│
├── Shots
│   ├── Metadata (title, duration, position, status)
│   ├── Intent (narrative purpose)
│   ├── Composition (framing, camera)
│   ├── Elements (linked characters, locations, objects)
│   │
│   └── Sessions[] (replaces versions)
│       ├── number: 1, 2, 3...
│       ├── subtitle: optional ("Initial exploration")
│       ├── status: active | completed | abandoned
│       ├── startedAt, lastActivityAt
│       │
│       └── Events[]
│           ├── Chat messages
│           ├── Prompts (versioned within session)
│           ├── Generations (linked to prompt)
│           ├── Imports (with lineage)
│           ├── Edits (external tool tracking)
│           ├── Notes
│           └── Selections/Approvals
│
├── Characters (richer: appearance prompts, reference images)
├── Locations (richer: mood, lighting notes)
├── Objects (richer: symbolic meaning, variations)
│
└── Assets (all images/videos with full metadata)
    ├── source: generated | imported | edited
    ├── session_id (which session created/imported it)
    ├── prompt_id (if generated)
    ├── parent_id (if derived from another asset)
    └── external_tool (if edited outside)
```

### File Structure Change

**Before (versions):**
```
shots/001_Castle_Entrance_abc123/
├── v01/
│   ├── images/
│   └── videos/
├── v02/
│   ├── images/
│   └── videos/
└── notes.md
```

**After (sessions):**
```
shots/001_Castle_Entrance_abc123/
├── sessions/
│   ├── session_001/
│   │   ├── session.json  (events, metadata)
│   │   ├── images/
│   │   └── videos/
│   └── session_002/
│       ├── session.json
│       ├── images/
│       └── videos/
├── selected/  (approved assets, or symlinks)
└── shot.json  (shot metadata, current thumbnail)
```

---

## User Workflows

### Workflow 1: Starting a New Project (Paid)

1. **Onboarding session** - AI-guided interview
   - "What's the tone? Dark, light, surreal?"
   - "Describe your main character"
   - "What visual style? Reference images?"

2. **Style guide generated** - Becomes base prompt for all generations

3. **Structure defined** - Shot count, act breakdown, duration targets

4. **Entities created** - Characters, locations, objects with detailed descriptions

### Workflow 2: Working on a Shot

1. **Open shot** → Start new session
2. **Describe intent** - "Vampire reveals himself in candlelight"
3. **Generate prompt** - System auto-includes style guide + character description
4. **Generate images** - Multiple variations
5. **Iterate** - Refine prompt, regenerate, compare
6. **External edit** - Export to Photoshop, re-import
7. **Upscale** - Send to Magnific, re-import
8. **Approve** - Set as shot thumbnail
9. **Session saved** - Full trail preserved

### Workflow 3: Collaboration (Paid)

1. **Director** works on shots, creates sessions
2. **Marks shots** for review
3. **Team members** view via share link
4. **Comments** on specific generations
5. **Approval flow** - draft → review → approved → final

---

## Competitive Landscape

### Existing Players (as of January 2026)

| Tool | What it does | Price range | Gap |
|------|--------------|-------------|-----|
| **LTX Studio** | End-to-end: script → storyboard → video | $15-125/mo | Generation-focused, doesn't document the process |
| **Shai Creative** | Script → storyboard → shot list → animatics | $12-79/mo | Automated but opaque - no visibility into iterations |
| **Boords** | Storyboard generator + client review | $9-89/mo | Static images only, no iteration tracking |
| **Katalist** | Script to video with character consistency | Varies | One-click magic - doesn't expose the process |
| **Storyboarder.ai** | Script upload → auto scene breakdown | Varies | Optimized for script-first, not visual exploration |
| **Google Flow** | Veo/Imagen/Gemini integration | TBD | Locked to Google ecosystem, unclear on project management |
| **Wonder Unit Storyboarder** | Free, open source drawing tool | Free | No AI generation, pure manual |

### What They All Share

Every tool in this space offers some variation of:
- "Script in, storyboard out" - automated pipelines
- "Prompt → generation" - single-shot workflows
- Collaboration as comments/approval - not process documentation

**They compete on generation speed and automation.**

### What Nobody Does

| What they do well | What they don't do |
|-------------------|-------------------|
| Generate images/video quickly | Track how you got there |
| One-shot prompt → result | Document iteration history |
| Multi-user collaboration | Capture the creative decision trail |
| Character consistency | Make the process reproducible |
| Script → visual automation | Support external tool workflows (Photoshop, Magnific) |

**The process evaporates.** Directors ask "how did you get that look?" and the answer is lost in ChatGPT history, Discord DMs, and browser tabs.

---

## Strategic Positioning

### Not Replacing - Adding a Layer

We don't reject the traditional film pipeline. We embrace it:
- Storyboard grid → film language everyone knows
- Shots, characters, locations → directors and producers understand this
- Status workflows → draft, review, approved, final

**But inside each shot**, where the actual creative work happens, we add something from a different world: **version control thinking**.

### The Developer Parallel

In software development, nobody just has "the code." They have:
- **Commits** - meaningful work chunks
- **Commit messages** - why this change
- **Diffs** - what changed
- **Full history** - how we got here
- **Branches** - exploring alternatives

This is so fundamental that it's invisible - Git isn't optional.

**AI filmmaking doesn't have this yet.**

The parallel is direct:

| Development | AI Filmmaking (Sessions) |
|-------------|--------------------------|
| Repository | Project |
| File | Shot |
| Commit | Session |
| Commit message | Session subtitle |
| Staged changes | Events (prompts, generations, edits) |
| Diff | Before/after within session |
| Branch | New session exploring different direction |
| HEAD | Active session |

### Session = The Fundamental Unit of Creative Work

A session isn't arbitrary like "v01, v02" - it corresponds to how people actually think:

> "I sat down Tuesday afternoon and worked on the castle shot. I tried making it darker, got some good results, marked one for later."

That's a session. It has:
- A beginning (you sat down)
- An intent (darker mood)
- Events (what you tried)
- An outcome (marked one)
- Potentially: continuation (you might come back)

Existing tools force you into either:
1. **One-shot automation** - script in, storyboard out, no iteration visible
2. **Chaos** - browser tabs, chat windows, downloads folder, no structure

Sessions are the middle ground: **structured iteration**.

### Competitive Summary

| Them | Us |
|------|-----|
| "Generate storyboards in minutes" | "Capture your creative process" |
| "AI does it for you" | "AI assists, you stay in control" |
| Output-focused | Process-focused |
| Locked to their models | Model-agnostic (bring your own keys) |
| Cloud-only | Local-first + cloud option |

**They compete on generation speed. We compete on workflow ownership.**

> "Other tools help you generate images. We help you make films."

---

## Technical Considerations

### Architecture Options

**Option A: Keep current stack, extend**
- Express + vanilla JS + JSON files
- Add session tracking to existing structure
- Pros: Fast iteration, you know the codebase
- Cons: May hit scaling limits for cloud tier

**Option B: Migrate to modern stack for cloud**
- Keep Electron version as-is (free tier)
- Build cloud version with Next.js + database
- Pros: Better for multi-user, real-time
- Cons: Two codebases to maintain

**Recommendation**: Start with Option A. Add sessions to current tool. Validate the concept. Migrate later if needed.

### AI Integration Points

1. **Onboarding** - Claude API for guided interview
2. **Prompt generation** - Claude for prompt crafting assistance
3. **Image generation** - OpenAI (GPT Image), Google (Imagen), etc.
4. **Video generation** - Google (Veo), Runway, Pika APIs
5. **Upscaling** - Magnific API (if available) or alternatives

### Pricing Model Considerations

- **Usage-based** for generation (pass-through API costs + margin)
- **Subscription** for collaboration features
- **Hybrid**: Base subscription + generation credits

---

## What's Already Built

| Component | Status |
|-----------|--------|
| Project structure | Done |
| Shot management (CRUD, grid, reorder) | Done |
| Version folders | Done |
| Character/location/object library | Done |
| Prompt storage (basic markdown) | Done |
| Thumbnail management | Done |
| Share links | Done |
| Clerk authentication | Done |
| Electron desktop app | Done |

**Foundation is solid.** Next step is adding sessions.

---

## Session UI Vision

*Documented: January 2026*

### The Core Insight: Sessions are Node Graphs

At their core, sessions are **node graphs**. Each node represents an artifact or action:

**Node Types:**
| Node Type | Description |
|-----------|-------------|
| **Prompt** | Initial prompt or prompt iteration (markdown/text) |
| **Image Gen** | Generated image(s) from a prompt |
| **Image Edit** | Manual edit (Photoshop, etc.) |
| **Image AI Edit** | AI-assisted edit (inpainting, outpainting, etc.) |
| **Video Gen** | Generated video from image or prompt |
| **Video Edit** | Manual video edit |
| **Video AI Edit** | AI-assisted video modification |
| **Tag** | Metadata attached to artifacts (Discard, Maybe, Selected) |
| **In/Out Points** | For video artifacts - mark segments worth keeping |
| **Comment** | Notes attached to any node |

**Why Node Graphs?**

Things branch out but also **regroup**. For example:
- An image + a prompt can wire together → image gen node
- Multiple images can merge → comparison or selection
- A video can spawn multiple tagged segments

The graph captures this naturally - linear timelines can't.

### Three Views of the Same Session

A session has three synchronized views:

#### 1. Node Graph View (Structure)
```
[Prompt v1] ──→ [Image Gen: 4 images]
                     │
                     ├──→ [Tag: Discard] (3 images)
                     │
                     └──→ [Image Edit: Photoshop] ──→ [Upscale: Magnific]
                                                            │
[Prompt v2] ──────────────────────────────────────────────→ [Image Gen: 2 images]
                                                                   │
                                                                   └──→ [Video Gen]
                                                                            │
                                                                            └──→ [In/Out: 0:02-0:04]
```

The graph shows **relationships and lineage** - how artifacts connect.

#### 2. Timeline View (Chronology)
```
┌─────────────────────────────────────────────────────────────┐
│  10:32  [Prompt] "Gothic castle, fog rolling in..."         │
│  10:33  [Image Gen] 4 images generated                      │
│  10:35  [Tag] 3 images marked "Discard"                     │
│  10:36  [Comment] "This one has the right mood"             │
│  10:40  [Image Edit] Exported to Photoshop                  │
│  10:52  [Import] Edited version                             │
│  10:53  [Upscale] Sent to Magnific                          │
│  11:01  [Import] Upscaled version                           │
│  ...                                                         │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  Chat input: "Make the shadows deeper on the left..."  │ │
│  └────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

Scrollable feed. Chat input at the bottom. **This is the working interface.**

Interaction model:
- Chat with a model → creates chat/prompt nodes
- Slash commands (`/generate`, `/upscale`, `/tag`) → create action nodes
- Each action appears in the feed as it happens

#### 3. Files View (Assets)
```
┌─────────────────────────────────────────────────────────────┐
│  Sort: [Newest] [Type] [Status]      Filter: [All] [Tagged] │
├─────────────────────────────────────────────────────────────┤
│  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐  ┌─────┐              │
│  │ img │  │ img │  │ img │  │ vid │  │ vid │              │
│  │ 001 │  │ 002 │  │ 003 │  │ 001 │  │ 002 │              │
│  └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘  └──┬──┘              │
│     │        │        │        │        │                  │
│   [Selected] [Maybe]  [-]    [In/Out]  [Discard]           │
└─────────────────────────────────────────────────────────────┘
```

Gallery of all artifacts. Each is **linked back** to its node in the graph.
Click an artifact → see its lineage in the graph view.

### App-Level UI: Arc Browser Model

The overall app structure follows the **Arc browser** paradigm:

```
┌──────────────────────────────────────────────────────────────────┐
│  ┌──────────┐                                                    │
│  │ Project  │  ← Thumbnail + name (like Arc favorites)           │
│  │ Thumb    │                                                    │
│  └──────────┘                                                    │
├──────────────────────────────────────────────────────────────────┤
│  [Storyboard] [Characters] [Locations] [Objects]                 │
│  ↑ Pinned tabs - always visible, quick access                    │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│  Session: Castle Entrance — 3              ● Active              │
│  Session: Forest Chase — 2                 ◐ Cooking             │
│  Session: Vampire Reveal — 1               ○ Completed           │
│  Session: Castle Entrance — 2              ◌ On Hold             │
│                                                                  │
│  ↑ Session tabs - can navigate between sessions                  │
│    Sessions can be "cooking" (generation in progress)            │
│    while you work on another                                     │
│                                                                  │
├──────────────────────────────────────────────────────────────────┤
│                                                                  │
│                    [Session Content Area]                        │
│                                                                  │
│            Timeline / Graph / Files views here                   │
│                                                                  │
└──────────────────────────────────────────────────────────────────┘
```

**Session Status Indicators:**
| Icon | Status | Meaning |
|------|--------|---------|
| ● | Active | Currently working in this session |
| ◐ | Cooking | Generation/processing in progress |
| ○ | Completed | Session finished, archived |
| ◌ | On Hold | Paused, resumable later |

**Key Behaviors:**
- Navigate between sessions while one is "cooking"
- Sessions persist their state - come back exactly where you left off
- Multiple sessions can be cooking simultaneously (background generation)

### The Slash Command Model

In the timeline view, the chat input supports slash commands:

```
/generate [prompt]     → Create image generation node
/video [prompt]        → Create video generation node
/upscale              → Upscale selected image
/tag [status]         → Tag selected artifacts (discard, maybe, selected)
/inout [start] [end]  → Mark in/out points on video
/comment [text]       → Add comment to selected node
/import               → Import external file
/export               → Export for external editing
```

Each command creates a node. The chat becomes the **command center** for the session.

---

## Open Questions

1. **Naming** - "Storyboard Tool" is generic. Product name needed for paid tier.

2. **Graph visualization library** - What's performant and flexible enough? (vis.js, react-flow, d3, custom?)

3. **Free ↔ Paid boundary** - What's enough value in free to build community, but enough locked in paid to convert?

4. **AI model partnerships** - Direct API integration vs. letting users bring their own keys?

5. **Mobile/tablet** - Relevant for review workflows? On-set reference?

6. **Session management** - How to handle many sessions? Search? Archive? Delete?

---

## Next Steps

### Near-term (extend current tool)
- [ ] Design session data structure
- [ ] Add session tracking to shot detail page
- [ ] Basic session UI (event log view)
- [ ] Prompt versioning (upgrade from markdown blob)

### Medium-term (validate concept)
- [ ] Use sessions on Castlevania project
- [ ] Gather feedback on workflow
- [ ] Refine session UI based on real use

### Longer-term (paid tier)
- [ ] Onboarding flow with Claude
- [ ] AI generation integration
- [ ] Collaboration features
- [ ] Cloud infrastructure

---

*This document captures product thinking as of January 2026. It's a living document - update as the vision evolves.*