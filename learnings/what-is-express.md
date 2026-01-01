# What is Express?

Express is a **minimal and flexible web application framework for Node.js**. It's the most popular framework for building web servers and APIs in JavaScript/Node.js.

## What Express Does

- Creates a web server that listens for HTTP requests
- Handles **routing** (deciding what happens when someone visits `/`, `/api/data`, etc.)
- Serves **static files** (HTML, CSS, images)
- Processes form data and JSON
- Manages **middleware** (functions that run between request and response)

## In the Storyboard Tool

In [[implementation-plan|our storyboard tool]], Express is initialized like this:

```javascript
const express = require('express');
const app = express();
app.listen(3000);  // Server runs on localhost:3000
```

This creates a local server so you can:
- View your storyboard in a browser
- Save/load data through API calls
- Interact with vignettes through a web interface

All running on your own machine, no internet required.

## Key Concepts Used in server.js

### Middleware
```javascript
app.use(express.json());  // Parses incoming JSON data
app.use(express.static(path.join(__dirname, 'public')));  // Serves static files
```

Middleware are functions that process requests before they reach your route handlers.

### Routes (API Endpoints)
```javascript
app.get('/api/storyboard', ...)   // GET = fetch data
app.put('/api/storyboard', ...)   // PUT = update data
app.post('/api/shots', ...)       // POST = create new data
app.delete('/api/shots/:id', ...) // DELETE = remove data
```

Each route handles a specific URL pattern and HTTP method.

### Route Parameters
```javascript
app.get('/api/shots/:id', ...)  // :id is a variable
// Accessing it: req.params.id
```

The `:id` syntax captures part of the URL as a variable.

## Why Express for This Project

Instead of just static HTML files, Express lets you build interactive features:
- Save storyboard data to JSON files
- Load vignettes dynamically
- Create/delete shot folders
- Eventually connect to AI APIs for prompt generation

It's the "backend" that makes your storyboard tool functional beyond displaying static content.

## Related

- [[implementation-plan]] - Full architecture overview
