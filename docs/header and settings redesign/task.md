# Header & Settings Redesign

## Header Bar
- [x] Replace right-side elements with 3 icon buttons (camera, paper plane, cog)
- [x] Position project title at far left with sans-serif font
- [x] Remove gray page name next to title
- [x] Align title and navigation bar

## Settings Modal (Notion-style)
- [x] Move project selection to modal
- [x] Move new project creation to modal
- [x] Column control slider (1-12) + number input
- [x] Remove responsive toggle
- [x] Add status toggle
- [x] Add streamlined view toggle (hide numbers/titles)
- [x] Ctrl+, keyboard shortcut

## Bug Fixes
- [x] Fix columnsSelect references → columnsSlider/columnsInput
- [x] Fix responsiveToggle references (removed)
- [x] Update applyGridConfig function
- [x] Update updateGridStyles function
- [x] Update handleConfigChange function

## Verification
- [x] Test header display
- [x] Test settings modal opening
- [x] Test Ctrl+, shortcut
- [x] Test column slider/input sync
- [x] Test toggles
- [x] Verify no console errors
