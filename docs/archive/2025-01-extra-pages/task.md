# Reference Library Enhancements

## Features to Add

### 1. Empty "+" Card for Quick Creation
- [x] Add empty card with "+" at end of character grid
- [x] Add empty card with "+" at end of location grid  
- [x] Add empty card with "+" at end of objects grid
- [x] Clicking opens the add modal

### 2. Add Objects Category
- [x] Backend: Add objects directory helpers and endpoints
- [x] Backend: Update initialization to create objects folder
- [x] Frontend: Create objects.html and objects.js
- [x] Frontend: Create object-detail.html and object-detail.js
- [x] Add Objects to navigation tabs
- [x] Add object token support {{object:Name}}

### 3. Drag-and-Drop Sorting (without numbers)
- [x] Add Sortable.js to character/location/object pages
- [x] Implement reorder endpoints in backend (characters/locations/objects)
- [x] Implement save order logic in frontend
- [x] Implement Ctrl+Click to rename logic in frontend
- [x] Save order in data files

### 4. Folder Rename on Name Change
- [x] Fix PUT endpoint to actually rename folders
- [x] Update description.md header when name changes

### 5. Auto-Thumbnail Promotion
- [x] Add logic to upload endpoints for characters (replaced watchers)
- [x] Add logic to upload endpoints for locations (replaced watchers)
- [x] Add logic to upload endpoints for objects (replaced watchers)
- [x] Auto-set thumbnail when first image added
