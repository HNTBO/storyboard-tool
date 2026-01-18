# Session Data Schema

*Document created: January 2026*
*Status: Design specification*
*Related issue: Storyboard_Tool-dyz*

---

## Overview

Sessions replace the version folder system (`v01/`, `v02/`) with meaningful work blocks that capture the creative process, not just the output.

**Key insight from product vision:** "Sessions are node graphs" - events have relationships and lineage, not just chronological order.

---

## Session Schema

```typescript
interface Session {
  // Identity
  id: string;              // UUID, e.g., "sess_a1b2c3d4"
  shotId: string;          // Reference to parent shot

  // Naming
  number: number;          // Auto-incremented: 1, 2, 3...
  subtitle: string | null; // Optional: "Initial exploration", "Darker mood"

  // Status
  status: SessionStatus;

  // Timestamps
  startedAt: string;       // ISO 8601: "2026-01-11T14:30:00.000Z"
  lastActivityAt: string;  // Updated on each event
  completedAt: string | null; // Set when status → completed

  // Content
  events: Event[];
}

type SessionStatus =
  | "active"      // Currently being worked on
  | "on_hold"     // Paused, resumable later
  | "completed"   // Finished, archived
  | "abandoned";  // Stopped, won't resume
```

### Status Transitions

```
         ┌──────────┐
         │  active  │ ←── New session starts here
         └────┬─────┘
              │
    ┌─────────┼─────────┐
    ▼         ▼         ▼
┌────────┐ ┌────────┐ ┌──────────┐
│on_hold │ │completed│ │abandoned │
└───┬────┘ └────────┘ └──────────┘
    │
    └──────► active (resume)
```

---

## Event Schema

Events are the atomic units within a session. Each event is a node in the session graph.

```typescript
interface Event {
  // Identity
  id: string;              // UUID, e.g., "evt_x1y2z3"
  type: EventType;

  // Timing
  timestamp: string;       // ISO 8601

  // Graph relationships
  parentIds: string[];     // Events this derives from (can be multiple)

  // Content (type-specific)
  data: EventData;

  // Metadata
  metadata?: {
    tool?: string;         // "photoshop", "magnific", "chatgpt", etc.
    model?: string;        // "gpt-image-1", "veo-3", etc.
    duration?: number;     // Processing time in ms (for generations)
  };
}

type EventType =
  // Text events
  | "chat"           // User message / conversation
  | "prompt"         // Generation prompt (versioned)
  | "comment"        // Note attached to artifact

  // Generation events
  | "image_gen"      // AI image generation
  | "video_gen"      // AI video generation

  // Edit events
  | "image_edit"     // Manual image edit (external tool)
  | "image_ai_edit"  // AI-assisted image edit (inpaint, outpaint)
  | "video_edit"     // Manual video edit
  | "video_ai_edit"  // AI-assisted video edit

  // Asset events
  | "import"         // External file imported
  | "export"         // File exported for editing
  | "upscale"        // Upscaling operation

  // Curation events
  | "tag"            // Tag applied (discard, maybe, selected)
  | "in_out"         // Video in/out points marked
  | "selection"      // Asset selected/approved
  | "thumbnail";     // Set as shot thumbnail
```

---

## Event Data Types

Each event type has specific data fields.

### Text Events

```typescript
// Chat message
interface ChatEventData {
  role: "user" | "assistant";
  content: string;
}

// Generation prompt
interface PromptEventData {
  content: string;           // The prompt text
  version: number;           // Within this session: 1, 2, 3...
  negative?: string;         // Negative prompt if applicable
  parameters?: {             // Model-specific params
    aspectRatio?: string;
    style?: string;
    [key: string]: unknown;
  };
}

// Comment/note
interface CommentEventData {
  content: string;
  attachedTo?: string;       // Event ID this comment is about
}
```

### Generation Events

```typescript
// Image generation
interface ImageGenEventData {
  promptEventId: string;     // Which prompt triggered this
  outputs: GeneratedAsset[];
  count: number;             // How many images generated
}

// Video generation
interface VideoGenEventData {
  promptEventId?: string;    // From prompt
  sourceImageId?: string;    // From image (image-to-video)
  outputs: GeneratedAsset[];
  duration?: number;         // Video length in seconds
}

interface GeneratedAsset {
  id: string;                // Asset ID for reference
  filename: string;          // e.g., "img_001.png"
  path: string;              // Relative path in session folder
  width?: number;
  height?: number;
}
```

### Edit Events

```typescript
// External edit (Photoshop, etc.)
interface ImageEditEventData {
  sourceAssetId: string;     // What was edited
  outputAssetId: string;     // Result
  tool: string;              // "photoshop", "lightroom", etc.
  description?: string;      // What was done
}

// AI-assisted edit
interface ImageAiEditEventData {
  sourceAssetId: string;
  outputAssetId: string;
  operation: "inpaint" | "outpaint" | "remove" | "replace" | "enhance";
  prompt?: string;           // If operation required a prompt
  mask?: string;             // Mask file path if applicable
}
```

### Asset Events

```typescript
// Import external file
interface ImportEventData {
  filename: string;
  path: string;
  source?: string;           // Where it came from: "photoshop", "download", etc.
  originalPath?: string;     // Original location before import
}

// Upscale operation
interface UpscaleEventData {
  sourceAssetId: string;
  outputAssetId: string;
  tool: string;              // "magnific", "topaz", etc.
  scale?: number;            // e.g., 2, 4
}
```

### Curation Events

```typescript
// Tag applied to asset
interface TagEventData {
  assetId: string;
  tag: "discard" | "maybe" | "selected" | "final";
  previousTag?: string;      // If changing from another tag
}

// Video in/out points
interface InOutEventData {
  assetId: string;           // Video asset
  inPoint: number;           // Seconds
  outPoint: number;          // Seconds
  label?: string;            // Optional name for this segment
}

// Selection/approval
interface SelectionEventData {
  assetId: string;
  action: "select" | "approve" | "reject";
  reason?: string;
}

// Set as thumbnail
interface ThumbnailEventData {
  assetId: string;
  previousAssetId?: string;  // What was thumbnail before
}
```

---

## File Structure

Sessions are stored in the shot folder:

```
shots/001_Castle_Entrance_abc123/
├── sessions/
│   ├── session_001/
│   │   ├── session.json     # Session metadata + events
│   │   ├── images/
│   │   │   ├── img_001.png
│   │   │   ├── img_002.png
│   │   │   └── ...
│   │   └── videos/
│   │       ├── vid_001.mp4
│   │       └── ...
│   │
│   └── session_002/
│       ├── session.json
│       ├── images/
│       └── videos/
│
├── selected/                 # Approved assets (copies or symlinks)
│   ├── final_image.png
│   └── final_video.mp4
│
└── shot.json                 # Shot metadata (replaces card in storyboard-data.json eventually)
```

### session.json Example

```json
{
  "id": "sess_a1b2c3d4",
  "shotId": "8533361f",
  "number": 1,
  "subtitle": "Initial exploration",
  "status": "completed",
  "startedAt": "2026-01-11T14:30:00.000Z",
  "lastActivityAt": "2026-01-11T16:45:00.000Z",
  "completedAt": "2026-01-11T16:45:00.000Z",
  "events": [
    {
      "id": "evt_001",
      "type": "prompt",
      "timestamp": "2026-01-11T14:30:00.000Z",
      "parentIds": [],
      "data": {
        "content": "Gothic castle entrance, thick fog rolling in, monochrome oil painting style",
        "version": 1,
        "parameters": {
          "aspectRatio": "16:9"
        }
      }
    },
    {
      "id": "evt_002",
      "type": "image_gen",
      "timestamp": "2026-01-11T14:30:45.000Z",
      "parentIds": ["evt_001"],
      "data": {
        "promptEventId": "evt_001",
        "count": 4,
        "outputs": [
          { "id": "asset_001", "filename": "img_001.png", "path": "images/img_001.png" },
          { "id": "asset_002", "filename": "img_002.png", "path": "images/img_002.png" },
          { "id": "asset_003", "filename": "img_003.png", "path": "images/img_003.png" },
          { "id": "asset_004", "filename": "img_004.png", "path": "images/img_004.png" }
        ]
      },
      "metadata": {
        "model": "gpt-image-1",
        "duration": 12500
      }
    },
    {
      "id": "evt_003",
      "type": "tag",
      "timestamp": "2026-01-11T14:32:00.000Z",
      "parentIds": ["evt_002"],
      "data": {
        "assetId": "asset_004",
        "tag": "selected"
      }
    },
    {
      "id": "evt_004",
      "type": "comment",
      "timestamp": "2026-01-11T14:32:30.000Z",
      "parentIds": ["evt_003"],
      "data": {
        "content": "This one has the right mood, but needs more shadow on the left",
        "attachedTo": "evt_003"
      }
    }
  ]
}
```

---

## ID Generation

All IDs use prefixed UUIDs for clarity:

| Entity | Prefix | Example |
|--------|--------|---------|
| Session | `sess_` | `sess_a1b2c3d4` |
| Event | `evt_` | `evt_x1y2z3` |
| Asset | `asset_` | `asset_001` |

Implementation: Use `crypto.randomUUID()` or similar, then prefix.

---

## Migration Path

### Phase 1: Coexistence
- Sessions live alongside existing version folders
- New work uses sessions
- Old work remains in `v01/`, `v02/` folders

### Phase 2: Migration Tool
- Script to convert version folders to sessions
- Each version becomes a session with basic events (imports)
- User can enrich with retroactive comments/tags

### Phase 3: Sessions Only
- Remove version folder support from new code
- Keep read-only access to legacy data

---

## API Endpoints (Proposed)

```
# Session CRUD
GET    /api/shots/:shotId/sessions
POST   /api/shots/:shotId/sessions
GET    /api/shots/:shotId/sessions/:sessionId
PUT    /api/shots/:shotId/sessions/:sessionId
DELETE /api/shots/:shotId/sessions/:sessionId

# Session status
PUT    /api/shots/:shotId/sessions/:sessionId/status

# Events
GET    /api/shots/:shotId/sessions/:sessionId/events
POST   /api/shots/:shotId/sessions/:sessionId/events
PUT    /api/shots/:shotId/sessions/:sessionId/events/:eventId
DELETE /api/shots/:shotId/sessions/:sessionId/events/:eventId

# Assets
POST   /api/shots/:shotId/sessions/:sessionId/assets  # Upload
GET    /api/shots/:shotId/sessions/:sessionId/assets/:assetId
```

---

## Open Questions

1. **Event ordering**: Use array order or explicit `order` field for graph layout?
2. **Large sessions**: Pagination strategy for sessions with 100+ events?
3. **Asset deduplication**: Same file used across sessions - copy or reference?
4. **Undo/redo**: Should events be immutable, or allow editing?

---

## Related Documents

- [product-vision.md](../product-vision.md) - Full product vision with session concept
- [api-endpoints.md](./api-endpoints.md) - Current API reference
