# Killing a Process on a Port

When a server process doesn't stop cleanly, it can leave a "zombie" process holding onto a port. This causes `EADDRINUSE` errors like "Address already in use :::3000". Here's how to find and kill it.

---

## Part 1: Linux / WSL

### Step 1: Find what's using the port

Use `lsof` (list open files) to find the process:

```bash
lsof -i :3000
```

- `lsof` = "list open files" (in Unix, network connections are files too)
- `-i` = filter by internet connections
- `:3000` = the port number to check

**Example output:**
```
COMMAND   PID   USER   FD   TYPE DEVICE SIZE/OFF NODE NAME
node    12345  user   23u  IPv4  45678      0t0  TCP *:3000 (LISTEN)
```

The `PID` column (12345) is the process ID you need.

**Alternative using `netstat`:**

```bash
netstat -tlnp | grep 3000
```

- `-t` = show TCP connections only
- `-l` = show only listening sockets (servers waiting for connections)
- `-n` = show numeric addresses (faster, skips DNS lookup)
- `-p` = show the process ID and name
- `grep 3000` = filter output to lines containing "3000"

**Alternative using `ss` (modern replacement for netstat):**

```bash
ss -tlnp | grep 3000
```

Same flags as netstat. `ss` is newer and faster on modern Linux.

### Step 2: Kill the process

Once you have the PID, terminate it:

```bash
kill 12345
```

- `kill` sends a signal to a process
- By default, it sends `SIGTERM` (signal 15) = "please terminate gracefully"
- The process can catch this signal and clean up before exiting

**If the process ignores the polite request, force kill it:**

```bash
kill -9 12345
```

- `-9` sends `SIGKILL` = "terminate immediately, no questions asked"
- The process cannot catch or ignore this signal
- Use as last resort since it doesn't allow cleanup

**One-liner to find and kill:**

```bash
lsof -ti :3000 | xargs kill -9
```

- `-t` = terse mode, outputs only the PID (no headers)
- `|` = pipe the output to the next command
- `xargs` = takes input and passes it as arguments to `kill`

---

## Part 2: Windows

### Step 1: Find what's using the port

Use `netstat` to find the process:

```powershell
netstat -ano | findstr :3000
```

- `-a` = show all connections and listening ports
- `-n` = show addresses and port numbers numerically
- `-o` = show the owning process ID (PID) for each connection
- `|` = pipe output to next command
- `findstr :3000` = filter to lines containing ":3000" (Windows equivalent of `grep`)

**Example output:**
```
TCP    0.0.0.0:3000    0.0.0.0:0    LISTENING    135224
```

- `0.0.0.0:3000` = listening on port 3000 on all network interfaces
- `LISTENING` = the port is open and waiting for connections
- `135224` = the PID (last column)

**Alternative using PowerShell:**

```powershell
Get-NetTCPConnection -LocalPort 3000
```

Look for the `OwningProcess` column in the output.

### Step 2: Identify the process (optional)

To confirm what program the PID belongs to:

```powershell
tasklist /FI "PID eq 135224"
```

- `tasklist` = shows all running processes
- `/FI` = apply a filter
- `"PID eq 135224"` = filter where PID equals 135224

**Example output:**
```
Image Name    PID      Session Name    Mem Usage
node.exe      135224   Console         66,140 K
```

Now you know it's a Node.js process.

### Step 3: Kill the process

```powershell
taskkill /PID 135224 /F
```

- `taskkill` = Windows command to terminate processes
- `/PID 135224` = specify which process by its ID
- `/F` = force termination (like `kill -9` on Linux)

**PowerShell one-liner:**

```powershell
Get-NetTCPConnection -LocalPort 3000 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

This finds the connection, gets its owning process, and force-stops it.

---

## Part 3: From WSL (Hybrid Situation)

When you're working in WSL but the Node process is running on the Windows side (common when using Windows Terminal or VS Code), Linux commands won't see the process.

**Use Windows commands with `.exe` suffix from WSL:**

Find the process:

```bash
netstat.exe -ano | grep ":3000"
```

Kill it:

```bash
taskkill.exe /PID 135224 /F
```

The `.exe` suffix tells WSL to run the Windows version of the command, which can see Windows processes.
