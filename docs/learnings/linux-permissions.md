---
tags: [learning, linux, permissions, vps]
created: 2026-01-08
description: Understanding Linux file permissions and commands
---

# Linux Permissions

Guide to understanding file permissions on Linux/Ubuntu.

## The `ls -la` Command

- `ls` = **l**i**s**t directory contents
- `-l` = **l**ong format (detailed view)
- `-a` = **a**ll files (includes hidden `.files`)

## Understanding Output

```
-rwxr-xr-x  1  fred  www-data  2048  Jan 08 10:30  filename
│├─┤├─┤├─┤  │   │      │        │         │           │
│ │  │  │   │   │      │        │         │           └─ Filename
│ │  │  │   │   │      │        │         └─ Last modified
│ │  │  │   │   │      │        └─ Size (bytes)
│ │  │  │   │   │      └─ Group
│ │  │  │   │   └─ Owner
│ │  │  │   └─ Hard links
│ │  │  └─ Others permissions
│ │  └─ Group permissions
│ └─ Owner permissions
└─ File type
```

## File Types

| Symbol | Meaning |
|--------|---------|
| `-` | Regular file |
| `d` | Directory |
| `l` | Symbolic link |

## Permission Characters

| Symbol | Meaning |
|--------|---------|
| `r` | Read |
| `w` | Write |
| `x` | Execute |
| `-` | Permission denied |

## Terminal Color Coding

When using `ls --color`:

| Color | Meaning |
|-------|---------|
| **Green** | Executable file |
| **Purple/Blue** | Directory |
| **White** | Regular file |
| **Cyan** | Symbolic link |

## Key Commands

### chmod (change mode)

```bash
# Remove execute permission
chmod -x filename

# Add execute permission
chmod +x filename

# Set specific permissions (owner:rwx, group:rx, others:rx)
chmod 755 filename
```

### chown (change owner)

```bash
# Change owner
sudo chown newowner filename

# Change owner and group
sudo chown newowner:newgroup filename

# Recursive
sudo chown -R user:group directory/
```

### chgrp (change group)

```bash
sudo chgrp newgroup filename
```

## Numeric Permissions

| Number | Permission |
|--------|------------|
| 4 | Read |
| 2 | Write |
| 1 | Execute |
| 0 | None |

Add them up: `rwx` = 4+2+1 = 7, `r-x` = 4+0+1 = 5

So `chmod 755` means:
- Owner: 7 (rwx)
- Group: 5 (r-x)
- Others: 5 (r-x)

## Related

- [[nginx]] — Config file permissions
- [[vps-deployment]] — Server management
