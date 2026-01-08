# Characters & Locations Reference Library - Walkthrough

## Overview

This feature adds a complete reference library system for **Characters** and **Locations** to the Storyboard Tool. Each project now has dedicated pages where you can define character and location references with images and detailed descriptions. These references can then be inserted into shot prompts using a token syntax that expands to full descriptions when copying.

## What Was Built

### New Pages

| Page | Purpose |
|------|---------|
| [characters.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/characters.html) | Grid view of all characters |
| [character-detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/character-detail.html) | Individual character editor |
| [locations.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/locations.html) | Grid view of all locations |
| [location-detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/location-detail.html) | Individual location editor |
| [objects.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/objects.html) | Grid view of all objects |
| [object-detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/object-detail.html) | Individual object editor |

### Navigation

The main header now includes navigation tabs:

**Storyboard** | **Characters** | **Locations** | **Objects**

These tabs appear on all pages and show an active state for the current section.

---

## Feature Details

### Characters & Locations Pages

Each reference entity (character or location) includes:
- **Name** - Displayed on the card and editable in the detail view
- **Thumbnail** - Set by double-clicking an image in the gallery
- **Images Gallery** - Drag & drop images to upload reference photos
- **Description** - Markdown text editor for detailed descriptions

### Folder Structure

When you create a character or location, the system creates:

```
Storyboard_Projects/{project}/
├── characters/
│   └── {Name}_{id}/
│       ├── images/
│       └── description.md
└── locations/
    └── {Name}_{id}/
        ├── images/
        └── description.md
```

### Prompt Integration

The shot detail page now has reference picker buttons above the prompts editor:

- **👤 Character** - Opens a picker to insert a character reference
- **🏰 Location** - Opens a picker to insert a location reference  
- **📦 Object** - Opens a picker to insert an object reference
- **📋 Expand & Copy** - Copies the prompt with all references expanded to full descriptions

### Token Syntax

References are inserted as tokens:
- `{{character:Alucard}}` - References a character named "Alucard"
- `{{location:Castle Entrance}}` - References a location named "Castle Entrance"
- `{{object:Vampire Killer}}` - References an object named "Vampire Killer"

When you click **Expand & Copy**, these tokens are replaced with the actual description content from each reference.

---

## Verification Results
- [x] Characters reordering persists after refresh
- [x] Locations reordering persists after refresh
- [x] Objects reordering persists after refresh
- [x] Ctrl+Click renaming works for all entities
- [x] Renaming correctly updates folder names and descriptions in the backend

> [!TIP]
> **Success**: All reference library enhancements are now fully functional and verified.


---

## Files Changed

### Backend
- [server.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/server.js) - Added CRUD endpoints for characters and locations

### Frontend - Core
- [index.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/index.html) - Added navigation tabs
- [detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/detail.html) - Added reference picker UI
- [api.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/api.js) - Added API methods for characters/locations
- [detail.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/detail.js) - Added reference picker logic
- [styles.css](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/css/styles.css) - Added navigation and picker styles

### Frontend - New Files
- [characters.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/characters.html)
- [characters.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/characters.js)
- [character-detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/character-detail.html)
- [character-detail.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/character-detail.js)
- [locations.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/locations.html)
- [locations.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/locations.js)
- [location-detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/location-detail.html)
- [location-detail.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/location-detail.js)
- [objects.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/objects.html)
- [objects.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/objects.js)
- [object-detail.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/object-detail.html)
- [object-detail.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/object-detail.js)
