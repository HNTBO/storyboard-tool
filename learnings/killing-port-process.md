# How to Kill a Process on a Port (Windows)

If you get an `EADDRINUSE` error (e.g., "Address already in use :::3000"), it means the previous instance of your app didn't close properly. Follow these steps to free up the port.

## 1. Find the Process ID (PID)
Open your terminal (PowerShell) and run:
```powershell
Get-NetTCPConnection -LocalPort 3000
```
Look for the **`OwningProcess`** ID number (e.g., `12345`).

**Alternative (`netstat`):**
```cmd
netstat -ano | findstr :3000
```
The PID is the number at the very end of the line.

## 2. Kill the Process
Run this command, replacing `12345` with the PID you found:
```powershell
taskkill /PID 12345 /F
```
*(The `/F` flag forces the process to stop immediately.)*

## Pro Tip: One-Liner
To find and kill the process in a single command (PowerShell only):
```powershell
Get-NetTCPConnection -LocalPort 3000 | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```
