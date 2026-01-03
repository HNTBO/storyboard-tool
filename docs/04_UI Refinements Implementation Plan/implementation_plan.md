# UI Refinements Implementation Plan

## Reference Mockup

![Mockup reference](file:///C:/Users/frede/.gemini/antigravity/brain/243b05ac-dfd7-40aa-881c-1f5676e92572/uploaded_image_1_1767428164015.png)

## User Review Required

> [!WARNING]
> **Font Licensing for Futura PT Medium**
> 
> Futura PT is a commercial font by Paratype requiring a license. Options:
> 1. **Adobe Fonts** - Free if you have Creative Cloud subscription
> 2. **Purchase license** from Paratype (~$30-50 for web)
> 3. **Use free alternative** - "Jost" from Google Fonts (very similar geometric sans-serif)
> 
> Please confirm which option you prefer.

---

## Proposed Changes

### 1. Font & Typography

#### [MODIFY] [styles.css](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/css/styles.css)
- Replace Playfair Display (serif) with Futura PT Medium (or Jost as fallback)
- Update `--font-display` CSS variable
- Project title styling:
  - Letter-spacing: `0.2em` (tracking 200)
  - Color: `#bcbcbc`
  - Centered position

#### [MODIFY] All HTML files
- Update Google Fonts link (or add Futura PT if local/Adobe Fonts)

---

### 2. Header Layout Redesign

New layout per mockup:
- **Left**: Navigation tabs only
- **Center**: Project title (wide letter-spacing, all caps)
- **Right**: Three icon buttons

#### [MODIFY] [storyboard.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/storyboard.html)
- Restructure header to: `nav | title | icons`

#### [MODIFY] [characters.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/characters.html)
- Complete header overhaul to match new layout
- Remove project dropdown, subtitle, inline controls
- Add icon buttons (settings)

#### [MODIFY] [locations.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/locations.html)
- Same as characters.html

#### [MODIFY] [objects.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/objects.html)
- Same as characters.html

---

### 3. Settings Modal Updates

#### Toggle Renaming (Storyboard)
| Old | New |
|-----|-----|
| "Show Status Labels" | "Show status" |
| "Streamlined View" | "Show title" |
| Remove "Hide position numbers..." hint | - |

#### Per-Page Display Settings
Add Display settings sections for each page in the sidebar:
- **Storyboard**: Columns, Show status, Show title
- **Characters**: Columns only
- **Locations**: Columns only  
- **Objects**: Columns only

#### [MODIFY] [storyboard.html](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/storyboard.html)
- Update toggle labels
- Add page-specific tabs in Display section

#### [MODIFY] [storyboard.js](file:///c:/Users/frede/Documents/aibox/Projects/Production/Castlevania/Storyboard_Tool/public/js/storyboard.js)
- Update logic to handle per-page settings

---

### 4. Other Pages - Settings Modal

#### [MODIFY] characters.html, locations.html, objects.html
- Add settings modal structure (shared with storyboard)
- Add icon button for settings
- Add keyboard shortcut Ctrl+,

#### [MODIFY] characters.js, locations.js, objects.js
- Add settings modal logic
- Add column control with slider + input

---

## Verification Plan

### Automated Tests
- Load each page and verify no console errors
- Test settings modal opens on all pages
- Test Ctrl+, shortcut on all pages

### Manual Verification
- Visual inspection against mockup
- Verify title centered with correct styling
- Verify toggles labeled correctly
