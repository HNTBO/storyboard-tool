# Git Setup

## What is Git vs GitHub?

**Git** is a version control system that runs locally on your computer. It tracks changes to your files and lets you:
- Save snapshots (commits) of your project at any point
- Go back to previous versions if something breaks
- See what changed and when

**GitHub** is a website that hosts Git repositories online. It adds:
- Cloud backup of your code
- Collaboration features (multiple people working together)
- Pull requests (proposing changes for review)
- Issues (bug tracking)

Think of it like: **Git = Word's track changes** / **GitHub = Google Docs sharing**

## Project .gitignore

The `.gitignore` file tells Git which files to NOT track:

```gitignore
# Dependencies
node_modules/

# Project data (shots, images, videos - too large for git)
shots/
data/

# OS files
.DS_Store
Thumbs.db

# Logs
*.log
npm-debug.log*

# Environment
.env
.env.local
```

### Why Exclude These?

- **node_modules/**: Huge folder, can be recreated with `npm install`
- **shots/**: Your media files (images, videos) - too large for Git, project-specific
- **data/**: Contains `storyboard-data.json` which changes frequently and is project-specific
- **.DS_Store, Thumbs.db**: OS junk files
- **.env**: May contain secrets/API keys

## Basic Git Commands

```bash
# See what's changed
git status

# Stage all changes
git add .

# Commit with a message
git commit -m "Add drag-drop upload feature"

# View commit history
git log --oneline

# Push to GitHub (after connecting remote)
git push
```

## What is a Pull Request?

A pull request (PR) is how you propose changes when collaborating:

1. You make changes on a "branch" (a parallel version)
2. You open a PR saying "please pull my changes into the main code"
3. Others review, discuss, suggest edits
4. Once approved, changes are merged

For solo projects, you typically don't need PRs - you just commit directly. PRs are mainly useful when:
- Working with others
- You want to review your own changes before merging
- Contributing to open-source projects

## Connecting to GitHub

If you want to push this repo to GitHub:

```bash
# Create a new repo on GitHub first, then:
git remote add origin https://github.com/yourusername/storyboard-tool.git
git push -u origin main
```

The `-u` flag sets up tracking so future `git push` commands know where to go.
