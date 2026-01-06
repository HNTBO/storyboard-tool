# TODO: Excalidraw Migration

Complete these steps when ready to finalize the Excalidraw separation.

## Local Steps (Your Machine)

- [ ] Create GitHub repo `excalidraw-self-hosted` at https://github.com/new
- [ ] Push the new repo:
  ```powershell
  cd "c:\Users\frede\Documents\aibox\Projects\Production\excalidraw-self-hosted"
  git init
  git add .
  git commit -m "Initial commit: self-hosted Excalidraw"
  git remote add origin https://github.com/HNTBO/excalidraw-self-hosted.git
  git branch -M main
  git push -u origin main
  ```

## VPS Steps (SSH to 46.62.220.149)

- [ ] Clone new Excalidraw repo:
  ```bash
  mkdir -p /var/www/excalidraw
  cd /var/www/excalidraw
  git clone https://github.com/HNTBO/excalidraw-self-hosted.git .
  ```

- [ ] Update docker-compose to use existing data:
  ```bash
  sed -i 's/excalidraw-data:\/data/\/var\/www\/excalidraw-data:\/data/' docker-compose.yml
  ```

- [ ] Stop old Excalidraw containers:
  ```bash
  cd /var/www/storyboard
  docker compose stop draw-api draw-web
  docker compose rm -f draw-api draw-web
  ```

- [ ] Start new Excalidraw:
  ```bash
  cd /var/www/excalidraw
  docker compose up -d --build
  ```

- [ ] Update Storyboard:
  ```bash
  cd /var/www/storyboard
  git pull
  docker compose up -d --build
  ```

- [ ] Verify both work:
  - https://tools.fmotion.fr
  - https://draw.fmotion.fr

## Cleanup (After Verification)

- [ ] Delete old folders from Storyboard:
  ```powershell
  cd "c:\Users\frede\Documents\aibox\Projects\Production\Castlevania\Storyboard_Tool"
  git rm -r draw_api draw_web
  git commit -m "Remove Excalidraw (moved to separate repo)"
  git push
  ```

---

Full guide: [excalidraw-separation-guide.md](excalidraw-separation-guide.md)
