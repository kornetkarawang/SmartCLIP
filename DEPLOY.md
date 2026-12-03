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

## aaPanel deployment (Docker Compose + Nginx reverse proxy)

aaPanel runs containers through its Docker module. Use the published image (no build).

### 1. Add the Compose project
- aaPanel -> **Docker** -> **Compose (编排)** -> **Add Compose**.
- Project name: `smartclip`. Paste the contents of **`docker-compose.aapanel.yml`**.
- Edit `SESSION_SECRET` (and optional `GEMINI_API_KEY`) **before** deploying.
- Submit -> aaPanel pulls `devlover0594/smartclip:latest` and starts it.
- (Image is public, so no Docker Hub login needed. If you make it private: Docker -> Hub -> log in to Docker Hub first.)

### 2. Reverse proxy + HTTPS (aaPanel's own Nginx)
1. **Website -> Add Site**: enter your domain (e.g. `smartclip.example.com`), no PHP needed.
2. Site **Settings -> Reverse Proxy -> Add reverse proxy**:
   - Proxy name: `smartclip`
   - Target URL: `http://127.0.0.1:3000`
   - Save.
3. **SSL -> Let's Encrypt**: issue a cert for the domain, enable **Force HTTPS**.

### 3. Required Nginx tweaks for SmartCLIP (important)
The AI endpoints (`/api/ai/transcribe`, `/api/ai/detect-subject`) POST **multi-MB bodies** (server limit 50MB) and can take ~60s. Nginx defaults will break them (413 / 504). In the reverse-proxy config (Site -> Reverse Proxy -> the proxy -> **Config file**, or the site's `.conf`), add inside the `location` block:
```nginx
client_max_body_size 60m;      # > the app's 50MB JSON limit
proxy_read_timeout 180s;       # long AI calls
proxy_send_timeout 180s;
proxy_connect_timeout 60s;
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```
Reload Nginx after editing.

### 4. Updating SmartCLIP (aaPanel)
After a new push to `main` (CI refreshes `:latest`):
- aaPanel -> Docker -> Compose -> `smartclip` -> **Re-pull image / redeploy**, or in the terminal:
```bash
docker pull devlover0594/smartclip:latest
docker compose -f <aapanel-compose-path>/docker-compose.yml up -d
```
Data persists in the named volume `smartclip_smartclip-data`.

## Notes / gotchas
- **esbuild peer conflict**: install flags use `--legacy-peer-deps` (root pins esbuild@^0.25, Vite 8 wants ^0.27/0.28). Don't remove the flag or the build fails.
- **`node:sqlite` is experimental** on Node 22 (prints a warning, works fine). The image pins `node:22-bookworm-slim`.
- **Sessions**: always set a fixed `SESSION_SECRET`, otherwise every restart logs all users out.
- The app is a single-page studio; the SPA fallback (`app.get('*')`) was fixed to Express-4 syntax so refreshing any path serves the app.
