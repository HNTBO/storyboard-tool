# VPS Upkeep - Basic Commands

Quick reference for maintaining the Storyboard Tool on the VPS.

## Check Current Branch

```bash
git branch --show-current
```

Or see all branches (current has `*`):

```bash
git branch
```

## Switch to Stable Branch

```bash
git checkout stable
```

## Pull Latest Changes

```bash
git pull origin stable
```

Or if already on stable:

```bash
git pull
```

## Rebuild and Restart with Docker

**Modern Docker syntax** (without hyphen):

```bash
docker compose up -d --build
```

**Legacy syntax** (with hyphen, if needed):

```bash
docker-compose up -d --build
```

**With sudo** (if you get permission errors):

```bash
sudo docker compose up -d --build
```

### Flags explained:
- `up` - Start containers
- `-d` - Detached mode (runs in background)
- `--build` - Rebuild images before starting

## Complete Update Workflow

```bash
# 1. Navigate to project directory
cd /var/www/storyboard

# 2. Check current branch
git branch --show-current

# 3. Switch to stable (if not already there)
git checkout stable

# 4. Pull latest changes
git pull origin stable

# 5. Rebuild and restart
docker compose up -d --build
```

## Optional: Avoid Needing Sudo for Docker

Add your user to the docker group:

```bash
sudo usermod -aG docker $USER
```

Then log out and back in for it to take effect.

## Check Docker Status

View running containers:

```bash
docker ps
```

View logs:

```bash
docker compose logs -f
```

Stop containers:

```bash
docker compose down
```
