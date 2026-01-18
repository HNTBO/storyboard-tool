# Moving Files Across Branches

A quick reference for getting files from one Git branch to another.

---

## Why "Checkout"? (The Library Metaphor)

The term **checkout** comes from a **library analogy**, not a hotel:

- When you **check out a book**, you're **retrieving a copy to work with**
- You're not "leaving" — you're **taking something from the repository**

So `git checkout stable` means: *"check out the contents of stable into my working directory."*

### Modern Alternatives (Git 2.23+)

Git acknowledged the confusion and split the command:

| Old Command | New Command | Purpose |
|-------------|-------------|---------|
| `git checkout <branch>` | `git switch <branch>` | Switch branches |
| `git checkout -- <file>` | `git restore --source=<branch> -- <file>` | Restore file contents |

Both syntaxes work. This guide uses the traditional `checkout` for compatibility, but `switch` and `restore` are clearer.

---

## Option 1: Checkout the File Directly (Recommended for Single Files)

Grabs the file in its current state from another branch. Clean and simple.

```powershell
# Switch to the target branch
git checkout stable

# Get the file from source branch
git checkout main -- path/to/file.md

# Commit it
git add path/to/file.md
git commit -m "Add file from main"

# Push
git push origin stable

# Switch back
git checkout main
```

**Best for:** Standalone files, documentation, configs.

### Option 1b: Same Thing, Modern Syntax (Git 2.23+)

```powershell
# Switch to the target branch
git switch stable

# Restore the file from source branch
git restore --source=main -- path/to/file.md

# Commit it
git add path/to/file.md
git commit -m "Add file from main"

# Push
git push origin stable

# Switch back
git switch main
```

---

## Option 2: Cherry-Pick a Commit

Applies a specific commit (with its message and authorship) to another branch.

```powershell
# Find the commit hash
git log --oneline -- path/to/file.md

# Switch to target branch
git checkout stable

# Cherry-pick the commit
git cherry-pick <commit-hash>

# Push
git push origin stable
```

**Best for:** Feature additions with meaningful commit history.

---

## Option 2b: Cherry-Pick with Selective Staging

When the commit contains more than you want, apply it without committing, then clean up.

```powershell
git checkout stable
git cherry-pick <commit-hash> --no-commit

# Unstage unwanted changes
git reset HEAD <unwanted-file>
git checkout -- <unwanted-file>

# Keep only what you want
git add path/to/file.md
git commit -m "Add specific file from main"
```

---

## When to Use What

| Scenario | Approach |
|----------|----------|
| Single file (doc, config) | **Option 1** - checkout file directly |
| Clean commit with one purpose | **Option 2** - cherry-pick |
| Commit has mixed changes | **Option 2b** - cherry-pick with `--no-commit` |
| Complex feature with dependencies | Consider merge or rebase instead |

---

## Risks with Cherry-Picking

- Commit touches many files → may break things
- Commit reverts or modifies shared code → conflicts
- Commit depends on other commits not in target branch → missing context

**Rule of thumb:** When in doubt, use Option 1 for files and reserve cherry-picking for well-scoped commits.
