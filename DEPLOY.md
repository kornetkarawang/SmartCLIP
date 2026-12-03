# Deploy SmartCLIP to a VPS (Docker)

This containerizes SmartCLIP and runs it on any Linux VPS with Docker.

## What the image does
- **Build stage**: `npm install --legacy-peer-deps` → `vite build` (frontend `dist/`) → `esbuild` bundles `server.ts` into a single `server.js`.
- **Runtime stage**: slim Node 22, production deps only, runs `node server.js`. Express serves the SPA + `/api/*` on port **3000**, stores SQLite in `/app/.data`, runs as non-root `node`.

## Prerequisites (on the VPS)
```bash
# Docker Engine + Compose plugin
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"   # re-login after this
docker --version && docker compose version
```

## 1. Get the code onto the VPS
```bash
git clone https://github.com/kornetkarawang/SmartCLIP.git
cd SmartCLIP
```

## 2. Configure environment
Create a `.env` next to `docker-compose.yml` (this file is git-ignored):
```bash
# Generate a strong, stable session secret (sessions survive restarts)
openssl rand -hex 32
```
`.env`:
```dotenv
SESSION_SECRET=<paste the hex above>
GEMINI_API_KEY=<optional: your Gemini key to enable server-side AI>
```
> `SESSION_SECRET` is required by compose. `GEMINI_API_KEY` is optional — without it the AI features fall back to the in-app "Generic OpenAI-compatible" provider.

## 3. Run

### Option A — pull the image built by GitHub Actions (recommended)
Every push to `main` publishes `devlover0594/smartclip:latest` to Docker Hub.
```bash
docker compose -f docker-compose.deploy.yml up -d
docker compose -f docker-compose.deploy.yml logs -f smartclip
```
To update later: `docker compose -f docker-compose.deploy.yml pull && docker compose -f docker-compose.deploy.yml up -d`
> If your Compose is older than v2.17 (no `pull_policy`), run `docker pull devlover0594/smartclip:latest` first.

### Option B — build the image on the VPS
```bash
docker compose up -d --build
docker compose logs -f smartclip      # should print: SmartCLIP server listening on http://localhost:3000
```

Either way the app binds to **127.0.0.1:3000** (localhost only). Verify locally on the VPS:
```bash
curl -s http://127.0.0.1:3000/api/health   # -> {"ok":true,...}
```
Reach it from the internet through the reverse proxy + HTTPS in step 5.

## 4. Firewall
```bash
# Do NOT expose 3000 publicly; only open HTTP/HTTPS for the proxy.
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

## 5. Domain + HTTPS — Caddy (recommended)
Point your domain's A record to the VPS IP, then Caddy auto-provisions a Let's Encrypt certificate.
```bash
# /etc/caddy/Caddyfile
smartclip.example.com {
    reverse_proxy 127.0.0.1:3000
}
```
```bash
sudo systemctl reload caddy
```
Open `https://smartclip.example.com`.

Nginx equivalent: `proxy_pass http://127.0.0.1:3000;` inside a server block secured with certbot.

> Want to expose the app directly on the public IP instead (no proxy/HTTPS)? Change the compose port to `"3000:3000"` and open 3000 in the firewall — not recommended for production.

## Common operations
```bash
docker compose up -d --build      # redeploy after code changes (git pull first)
docker compose restart            # quick restart
docker compose down               # stop & remove container (volume/data kept)
docker volume ls                  # find smartclip data volume
```

## Backup / restore data (SQLite)
```bash
# Backup
docker run --rm -v smartclip_smartclip-data:/data -v "$PWD":/backup alpine \
  tar czf /backup/smartclip-data-$(date +%F).tar.gz -C /data .
# Restore
docker run --rm -v smartclip_smartclip-data:/data -v "$PWD":/backup alpine \
  tar xzf /backup/smartclip-data-YYYY-MM-DD.tar.gz -C /data
```

## Updating SmartCLIP later
```bash
cd SmartCLIP
git pull
docker compose up -d --build
```

## Notes / gotchas
- **esbuild peer conflict**: install flags use `--legacy-peer-deps` (root pins esbuild@^0.25, Vite 8 wants ^0.27/0.28). Don't remove the flag or the build fails.
- **`node:sqlite` is experimental** on Node 22 (prints a warning, works fine). The image pins `node:22-bookworm-slim`.
- **Sessions**: always set a fixed `SESSION_SECRET`, otherwise every restart logs all users out.
- The app is a single-page studio; the SPA fallback (`app.get('*')`) was fixed to Express-4 syntax so refreshing any path serves the app.
