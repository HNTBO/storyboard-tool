# UI Refinements - Completed

## Summary
Implemented header redesign with centered title, Futura PT font integration, updated settings toggles, and aligned all pages with the new design.

## Changes Made

### Header Layout (All Pages)
- **Navigation tabs** on the LEFT
- **Project title** CENTERED with:
  - Font: Futura PT Medium (with Jost fallback)
  - Letter-spacing: 0.2em
  - Color: #bcbcbc
  - Uppercase text
- **Icon buttons** on the RIGHT

![Storyboard header](storyboard_header.png)
![Characters header](characters_header.png)

### Settings Modal Updates
- Toggle labels renamed:
  - "Show Status Labels" → **"Show status"**
  - "Streamlined View" → **"Show title"**
- Removed hint text
- Added per-page display settings tabs

![Settings modal](settings_modal.png)

### Files Modified

| File | Changes |
|------|---------|
| [styles.css](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/css/styles.css) | Font, header layout, hide-titles class |
| [storyboard.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/storyboard.html) | New header, Adobe Fonts link, toggle labels |
| [storyboard.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/storyboard.js) | titleToggle logic replacing streamlinedToggle |
| [characters.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/characters.html) | Complete rewrite with new header + settings |
| [characters.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/characters.js) | Settings modal logic |
| [locations.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/locations.html) | Complete rewrite with new header + settings |
| [locations.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/locations.js) | Settings modal logic |
| [objects.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/objects.html) | Complete rewrite with new header + settings |
| [objects.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/objects.js) | Settings modal logic |

---

## Action Required: Adobe Fonts Setup

> [!IMPORTANT]
> **You need to replace the placeholder kit ID with your actual Adobe Fonts project ID.**
> 
> 1. Go to [fonts.adobe.com](https://fonts.adobe.com)
> 2. Add "**Futura PT**" to a web project
> 3. Copy the kit ID (e.g., `abc1def`)
> 4. Replace `xxxxxxx` in your HTML files:
>    ```html
>    <link rel="stylesheet" href="https://use.typekit.net/YOUR_KIT_ID.css">
>    ```

The placeholder is in:
- storyboard.html
- characters.html
- locations.html
- objects.html

---

## Verification Results
- ✅ Header layout matches mockup
- ✅ Title centered with correct styling
- ✅ Toggle labels updated
- ✅ Ctrl+, shortcut works on all pages
- ✅ Settings modal with per-page tabs
