---
tags: [tech, git, github, version-control]
created: 2026-01-08
description: Version control system and GitHub hosting
---

# Git & GitHub

**Git** is a version control system that tracks changes to files. **GitHub** is a website that hosts Git repositories online.

## Git vs GitHub

| Git | GitHub |
|-----|--------|
| Runs locally on your computer | Website/cloud service |
| Tracks changes, creates commits | Hosts repos, enables collaboration |
| Works offline | Requires internet |
| Free, open-source | Free for public/private repos |

Think of it like: **Git = Word's track changes** / **GitHub = Google Docs sharing**

## Key Concepts

### Repository (Repo)
A folder tracked by Git. Contains your code and its history.

### Commit
A snapshot of your files at a point in time. Each commit has:
- Unique ID (hash)
- Message describing the change
- Timestamp and author

### Branch
A parallel version of your code. `main` is the default branch.

### Remote
A copy of your repo on GitHub. Called `origin` by default.

## Common Commands

```bash
# Check status
git status

# Stage changes
git add .                    # All files
git add filename.js          # Specific file

# Commit
git commit -m "Add feature X"

# Push to GitHub
git push

# Pull from GitHub
git pull

# View history
git log --oneline -10

# Discard local changes
git checkout -- filename.js
git reset --hard HEAD        # ⚠️ Discards ALL uncommitted changes
```

## .gitignore

Tells Git which files to NOT track:

```gitignore
# Dependencies
node_modules/

# Project data (too large)
shots/

# Secrets
.env

# OS files
.DS_Store
Thumbs.db
```

## VPS Deploy Keys

For servers to pull without password prompts:

```bash
# On VPS: Generate SSH key
ssh-keygen -t ed25519 -C "vps-deploy"

# Just press Enter when prompted for filename (uses default)
# Press Enter again for no passphrase (or set one for extra security)

# Copy public key
cat ~/.ssh/id_ed25519.pub
```

### Key Format

The output looks like this (use the entire line):

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIB5vqhM1snopDsgoT6oo0n17+aAjQTC5UpgZghUHa6LB vps-deploy
```

| Part | Example | Purpose |
|------|---------|---------|
| Key type | `ssh-ed25519` | Algorithm used |
| Key data | `AAAAC3NzaC1l...` | The actual public key |
| Comment | `vps-deploy` | Your label (from `-C` flag) |

**Use all three parts together** when adding to GitHub.

### Adding to GitHub

1. Go to your repo → **Settings** → **Deploy keys** → **Add deploy key**
2. Give it a title (e.g., "VPS Production")
3. Paste the entire public key line
4. Leave "Allow write access" unchecked (read-only is safer)
5. Click **Add key**

### Switch Remote to SSH

```bash
# Check current remote
git remote -v

# Switch from HTTPS to SSH
git remote set-url origin git@github.com:username/repo.git

# Test connection
ssh -T git@github.com
```

## Git Stash

Temporarily save uncommitted changes:

```bash
git stash push -m "work in progress"  # Save changes
git pull                               # Update repo
git stash pop                          # Restore changes
```

## Related

- [[vps-deployment]] — Using Git to deploy to VPS
