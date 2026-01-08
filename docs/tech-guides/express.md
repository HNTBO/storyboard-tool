---
tags: [tech, express, nodejs, backend]
created: 2026-01-08
description: Minimal web framework for Node.js
---

# Express

Express is a **minimal and flexible web framework for Node.js**. It's the most popular framework for building web servers and APIs in JavaScript.

## What Express Does

- Creates a web server that listens for HTTP requests
- Handles **routing** (what happens when someone visits `/`, `/api/data`, etc.)
- Serves **static files** (HTML, CSS, images)
- Processes form data and JSON
- Manages **middleware** (functions that run between request and response)

## Basic Setup

```javascript
const express = require('express');
const app = express();

// Middleware
app.use(express.json());  // Parse JSON bodies
app.use(express.static('public'));  // Serve static files

// Start server
app.listen(3000, () => console.log('Server running on port 3000'));
```

## Routing

```javascript
// HTTP Methods
app.get('/api/data', (req, res) => {});    // Fetch data
app.post('/api/data', (req, res) => {});   // Create data
app.put('/api/data/:id', (req, res) => {}); // Update data
app.delete('/api/data/:id', (req, res) => {}); // Delete data

// Route parameters
app.get('/api/shots/:id', (req, res) => {
  const shotId = req.params.id;  // Access :id from URL
});

// Query strings
// GET /api/search?q=hello
app.get('/api/search', (req, res) => {
  const query = req.query.q;  // "hello"
});
```

## Middleware

Middleware are functions that run **before** your route handler:

```javascript
// Built-in middleware
app.use(express.json());  // Parse JSON request bodies
app.use(express.static('public'));  // Serve static files

// Custom middleware
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  next();  // Continue to next middleware/route
});

// Route-specific middleware
app.get('/admin', requireAuth, (req, res) => {
  // requireAuth runs first
});
```

## Request & Response

```javascript
app.post('/api/shots', (req, res) => {
  // Request
  req.body       // POST/PUT body (JSON)
  req.params     // URL parameters (:id)
  req.query      // Query string (?key=value)
  req.headers    // HTTP headers

  // Response
  res.json({ success: true });      // Send JSON
  res.status(404).json({ error }); // Set status + send
  res.sendFile('/path/to/file');   // Send file
  res.redirect('/other-page');     // Redirect
});
```

## Related

- [[nodejs]] — Runtime that Express runs on
- [[multer]] — File upload middleware for Express
- [[clerk]] — Authentication middleware
