# Storyboard Tool

## VPS Update Commands

Use these commands on the VPS to pull the latest code and restart the app:

```bash
cd /var/www/storyboard
git checkout stable
git pull origin stable
docker compose up -d --build
```

## Notes

- The path is `/var/www/storyboard`, not `/www/storyboard`.
- The modern Docker command is `docker compose`, not `docker compose -up`.
- `-d` runs the containers in the background.
- `--build` rebuilds the `storyboard` image after pulling new code.

## Quick Checks

```bash
docker compose ps
docker compose logs -f storyboard
```

If you deploy a branch other than `stable`, replace `stable` in the `git checkout` and `git pull` commands.
