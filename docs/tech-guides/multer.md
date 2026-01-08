---
tags: [tech, multer, nodejs, file-handling]
created: 2026-01-08
description: Node.js middleware for handling file uploads
---

# Multer

Multer is a **Node.js middleware** for handling file uploads. It processes `multipart/form-data` (the format browsers use for file uploads).

## Why Multer?

- Express can't handle file uploads natively
- Multer parses the upload and saves files to disk
- Handles multiple files, file size limits, type filtering

## Basic Setup

```javascript
const multer = require('multer');

// Configure where and how to save files
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, './uploads/');  // Folder to save to
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);  // Keep original name
  }
});

const upload = multer({ storage });
```

## Using in Routes

```javascript
// Single file upload
app.post('/upload', upload.single('file'), (req, res) => {
  console.log(req.file);  // Uploaded file info
});

// Multiple files
app.post('/upload', upload.array('files'), (req, res) => {
  console.log(req.files);  // Array of files
});
```

## In This Project

Used for drag-and-drop image/video uploads on the detail page:

```javascript
app.post('/api/shots/:id/upload/:type', upload.array('files'), (req, res) => {
  const type = req.params.type;  // 'images' or 'videos'
  const uploadedFiles = req.files.map(f => f.filename);
  res.json({ success: true, files: uploadedFiles });
});
```

## Frontend Side

```javascript
async function uploadFiles(shotId, type, files) {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }

  // Note: Don't set Content-Type header — browser does it automatically
  const response = await fetch(`/api/shots/${shotId}/upload/${type}`, {
    method: 'POST',
    body: formData
  });
  return response.json();
}
```

## Related

- [[express]] — The web framework Multer plugs into
- [[drag-drop-upload]] — Full implementation guide
