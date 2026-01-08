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

# Copy public key
cat ~/.ssh/id_ed25519.pub

# Add to GitHub: Settings → Deploy Keys → Add (read-only)

# Switch remote to SSH
git remote set-url origin git@github.com:username/repo.git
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
