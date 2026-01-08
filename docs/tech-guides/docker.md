---
tags: [tech, docker, deployment, vps]
created: 2026-01-08
description: Container technology for packaging and running applications
---

# Docker

Docker packages applications into **containers** — isolated environments that include everything an app needs to run.

## Why Docker?

| Benefit | Explanation |
|---------|-------------|
| **Reproducibility** | Same environment on VPS as on your PC |
| **Isolation** | Each app in its own container, won't conflict |
| **Easy cleanup** | `docker compose down` removes everything |
| **Easy updates** | `docker compose up --build` rebuilds |

## Key Concepts

### Images vs Containers
- **Image** = Blueprint (like a class definition)
- **Container** = Running instance (like an object)

### Dockerfile
Defines how to build an image:
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
CMD ["node", "server.js"]
```

### Docker Compose
Runs **multiple containers** together using `docker-compose.yml`:
```yaml
services:
  storyboard:
    build: .
    ports:
      - "3000:3000"
    volumes:
      - ../Storyboard_Projects:/Storyboard_Projects
```

## Common Commands

```bash
# Start all services (detached)
docker compose up -d

# Rebuild and start
docker compose up -d --build

# Stop all services
docker compose down

# View running containers
docker ps

# View logs
docker compose logs -f

# Stop specific service
docker compose stop storyboard
```

## In This Project

The VPS runs multiple Docker stacks:
```
/var/www/storyboard/docker-compose.yml    → storyboard + syncthing
/var/www/excalidraw/docker-compose.yml    → draw-api + draw-web
```

Each stack is independent — you can update one without affecting others.

## Related

- [[nginx]] — Routes traffic to Docker containers
- [[vps-deployment]] — Full deployment guide
