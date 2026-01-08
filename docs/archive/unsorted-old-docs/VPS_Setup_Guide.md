# VPS Setup and Security Guide
**Source:** [Self Host 101 - Set up and Secure Your Own Server (Syntax)](https://www.youtube.com/watch?v=Q1Y_g0wMwww)

This guide details the steps to set up and secure a customized Virtual Private Server (VPS), typically running Ubuntu or Debian.

## 1. Connect to Your VPS
Initially, you will connect as the `root` user using the IP address provided by your VPS provider.

```bash
ssh root@<YOUR_SERVER_IP>
```
*If prompted about authenticity, type `yes`.*

## 2. Update and Upgrade Packages
Ensure your system uses the latest software versions to patch security vulnerabilities.

```bash
apt update
apt upgrade
```
*If prompted restart services, you can generally select the defaults.*

## 3. Security: Change Root Password
Even if you use keys later, it's good practice to ensure the root password is secure.

```bash
passwd
```

## 4. Create a Non-Root User
Running as root is dangerous. Create a new user with sudo privileges.

```bash
adduser <your-username>
```
*Follow the prompts to set a password and user details.*

Add the new user to the `sudo` group:
```bash
usermod -aG sudo <your-username>
```

**Disconnect from root:**
```bash
exit
```

## 5. SSH Key Authentication
Set up SSH keys for secure password-less login.

**On your LOCAL machine (your computer):**
1. Generate a key pair (if you haven't already):
   ```bash
   ssh-keygen -t ed25519 -C "your-email@example.com"
   ```
2. Copy the public key to your VPS:
   *Option A: Use `ssh-copy-id` (easiest)*
   ```bash
   ssh-copy-id <your-username>@<YOUR_SERVER_IP>
   ```
   *Option B: Manual Copy*
   - Copy the content of your public key (`cat ~/.ssh/id_ed25519.pub`).
   - SSH into the server: `ssh <your-username>@<YOUR_SERVER_IP>`
   - Create the directory: `mkdir -p ~/.ssh`
   - Paste the key: `echo "YOUR_PUBLIC_KEY_CONTENT" >> ~/.ssh/authorized_keys`
   - Set permissions: `chmod 700 ~/.ssh && chmod 600 ~/.ssh/authorized_keys`

**Verify Login:**
Open a new terminal and verify you can login without a password:
```bash
ssh <your-username>@<YOUR_SERVER_IP>
```

## 6. Blind Hardening (Disable Root & Password Login)
Once you have confirmed SSH key login works, disable less secure access methods.

Edit the SSH configuration file:
```bash
sudo nano /etc/ssh/sshd_config
```

Find and modify (or add) the following lines:
```ssh
PermitRootLogin no
PasswordAuthentication no
```
*(Use `Ctrl+W` in Nano to search)*

Restart the SSH service to apply changes:
```bash
sudo systemctl restart ssh
```

## 7. Network & Firewall (UFW)
Configure the firewall to only allow necessary traffic.

**Check Status:**
```bash
sudo ufw status
```

**Allow SSH (Critical!):**
```bash
# If using default port 22
sudo ufw allow ssh

# OR if using a specific port (e.g., 2222)
# sudo ufw allow 2222/tcp
```

**Enable Firewall:**
```bash
sudo ufw enable
```

**Other Rules (Optional):**
- **Web Server:** `sudo ufw allow http` (80) & `sudo ufw allow https` (443)
- **Restrict to Specific IP (for SSH):**
  ```bash
  sudo ufw allow from <YOUR_HOME_IP> to any port 22
  sudo ufw allow from 82.67.182.156 to any port 22
  sudo ufw allow from 82.67.182.156 to any port 42345
  ``` 

## 8. Change SSH Port (Optional)
Changing the default port (22) reduces noise from automated bots.

1. Edit config: `sudo nano /etc/ssh/sshd_config`
2. Change `Port 22` to something effectively random, e.g., `Port 42345`.
3. **Important:** Allow the new port in UFW first!
   ```bash
   sudo ufw allow 42345/tcp
   ```
4. Restart SSH: `sudo systemctl restart ssh`
5. Login with new port: `ssh -p 42345 <user>@<IP>`

## 9. Automatic Updates
Keep your server patched automatically.

Install `unattended-upgrades`:
```bash
sudo apt install unattended-upgrades
```

Enable it (usually enabled by default on installation, but to be sure):
```bash
sudo dpkg-reconfigure --priority=low unattended-upgrades
```
*Select "Yes" when prompted.*
