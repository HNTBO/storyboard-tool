---
tags: [learning, file-handling, multer, frontend]
created: 2024-12-15
description: Drag-and-drop file upload implementation for images and videos
---

# Drag-and-Drop File Upload

## What It Does

On the detail page, you can drag images or videos directly onto the gallery areas to upload them to the shot folder.

## Frontend Implementation

### Event Setup

```javascript
function setupDragDrop(gallery, type) {
  // Prevent default browser behavior (opening file)
  ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
    gallery.addEventListener(eventName, (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
  });

  // Visual feedback on drag
  ['dragenter', 'dragover'].forEach(eventName => {
    gallery.addEventListener(eventName, () => {
      gallery.classList.add('gallery--dragover');
    });
  });

  ['dragleave', 'drop'].forEach(eventName => {
    gallery.addEventListener(eventName, () => {
      gallery.classList.remove('gallery--dragover');
    });
  });

  // Handle the drop
  gallery.addEventListener('drop', async (e) => {
    const files = [...e.dataTransfer.files];
    // Validate and upload...
  });
}
```

### File Validation

```javascript
const validExtensions = type === 'images'
  ? ['.png', '.jpg', '.jpeg', '.webp', '.gif']
  : ['.mp4', '.webm', '.mov'];

const validFiles = files.filter(f => {
  const ext = '.' + f.name.split('.').pop().toLowerCase();
  return validExtensions.includes(ext);
});
```

### API Call

```javascript
async uploadFiles(id, type, files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  const response = await fetch(`/api/shots/${id}/upload/${type}`, {
    method: 'POST',
    body: formData  // No Content-Type header - browser sets it with boundary
  });
  return response.json();
}
```

## Backend Implementation (Multer)

### Installation

```bash
npm install multer
```

### Configuration

```javascript
const multer = require('multer');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const shotId = req.params.id;
    const type = req.params.type; // 'images' or 'videos'

    // Find the shot folder
    const card = storyboardData.cards.find(c => c.id === shotId);
    const destPath = path.join(SHOTS_DIR, card.folderName, type);

    cb(null, destPath);
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname); // Keep original filename
  }
});

const upload = multer({ storage });
```

### Endpoint

```javascript
app.post('/api/shots/:id/upload/:type', upload.array('files'), async (req, res) => {
  const uploadedFiles = req.files.map(f => f.filename);

  res.json({
    success: true,
    files: uploadedFiles,
    message: `Uploaded ${uploadedFiles.length} files`
  });
});
```

## CSS Styling

```css
.gallery--dragover {
  border-color: var(--accent-gold);
  background: rgba(212, 175, 55, 0.1);
}

.gallery--dragover::after {
  content: 'Drop files here';
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.7);
  color: var(--accent-gold);
  font-size: 1.25rem;
  pointer-events: none;
}
```

## User Experience

- Drag files onto the images gallery → uploads to `shots/{folder}/images/`
- Drag files onto the videos gallery → uploads to `shots/{folder}/videos/`
- Invalid file types are filtered with a toast notification
- Gallery refreshes automatically after upload
- Works alongside the auto-thumbnail feature (first image auto-promotes)
