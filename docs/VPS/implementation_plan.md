# Server Configuration Plan

This plan outlines the steps to configure a fresh VPS (Ubuntu 22.04 LTS or 24.04 LTS) to host the Storyboard Tool.

## User Review Required

> [!IMPORTANT]
> This plan assumes you are using **Ubuntu 22.04** or **24.04**. If you chose a different OS (like Debian or CentOS), some commands will differ.

## Proposed Changes

I will generate a bash script (`setup_server.sh`) and a deployment guide.

### Automation Script (`setup_server.sh`)

The script will handle:
*   **System Update**: `apt update && apt upgrade`
*   **Dependencies**: `curl`, `git`, `build-essential`
*   **Node.js Setup**: Install Node.js 20.x (LTS)
*   **Process Manager**: Install `pm2` to keep the app running.
*   **Web Server**: Install and configure `nginx` as a reverse proxy.
*   **Firewall**: Configure `ufw` to allow SSH, HTTP, and HTTPS.
*   **Directory Setup**: Create `/var/www/storyboard` with correct permissions.

### Deployment Guide (`deployment_guide.md`)

This document will explain:
1.  How to SSH into your new server.
2.  How to run the `setup_server.sh` script.
3.  How to upload your project files (since it seems to be a local project, we might need to verify if it's on GitHub/GitLab or if we need to rsync it). *Self-correction: The user is working locally. Use `scp` or `rsync` instructions.*

## Verification Plan

### Manual Verification
*   The script will print "Setup Complete" upon success.
*   User will be able to verify Nginx is running with `systemctl status nginx`.
*   User will be able to see the "Welcome to nginx" (or the app if deployed) via the IP address.
