# Header & Settings Redesign

## Overview

Redesign the top bar with icon buttons, a Notion-style settings modal, and improved layout hierarchy.

## Header Layout Changes

**Current → New:**
```
[Project Select] [+] | [Nav: Storyboard | Characters...] | [Title] [Subtitle] | [Buttons + Controls]
                                            ↓
[Title] [Nav: Storyboard | Characters...] ........................ [📷] [✈️] [⚙️]
```

- **Left side:** Project title (sans-serif, bottom-aligned with nav)
- **Center:** Navigation bar (bottom-aligned with title)
- **Right side:** 3 icon buttons only (Snapshots, Share, Settings)
- **Remove:** Project select from header, gray subtitle, all controls

---

## Proposed Changes

### 1. Header HTML (`storyboard.html`)

- Remove: `header__project` (select + new btn), `header__subtitle`, `header__controls` (buttons + grid-controls)
- Add: `header__icons` with 3 icon buttons
- Reorder: Title first, then nav

### 2. Settings Modal (NEW)

Notion-style 2-panel modal with:
- **Left sidebar:** "Project", "Display" sections
- **Right panel:** Settings for selected section

**Settings:**
- Project: Select + Create new
- Columns: Slider (1-12) + number input
- Show Status: Toggle
- Show Numbers/Titles: Toggle
- *(Remove Responsive toggle)*

### 3. CSS Updates

- Header: flexbox with title + nav left-aligned, icons right
- Title: sans-serif (Inter), slightly larger than nav, bottom-aligned
- Icon buttons: minimal style (24px icons)
- Settings modal: dark sidebar + lighter content area

### 4. JS Updates

- Add keyboard shortcut: `Ctrl+,` → open settings
- Move grid config from header to settings
- Add "streamlined view" toggle (hide numbers/titles)

---

## Files to Modify

| File | Changes |
|------|---------|
| [storyboard.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/storyboard.html) | Header layout, add settings modal |
| [storyboard.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/storyboard.js) | Settings modal logic, keyboard shortcut |
| [styles.css](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/css/styles.css) | Header styles, settings modal styles |

---

## Verification Plan

1. Header layout: title + nav left, icons right
2. Settings modal opens with ⚙️ click or Ctrl+,
3. All settings work (columns slider, toggles)
4. Streamlined view hides numbers/titles correctly
