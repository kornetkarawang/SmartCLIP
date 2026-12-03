# syntax=docker/dockerfile:1
# SmartCLIP — production Docker image (multi-stage)
# Build:  vite build -> dist/  +  esbuild bundle server.ts -> server.js
# Run:    node server.js  (Express serves dist/ + /api/* on PORT, default 3000)

########## BUILD STAGE ##########
FROM node:22-bookworm-slim AS build
WORKDIR /app

# Install all dependencies (dev + prod) required to build the app.
# --legacy-peer-deps is required: root pins esbuild@^0.25 while Vite 8 wants
# esbuild@^0.27/0.28 (the project ships a bun.lock that tolerates this).
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps --no-audit --no-fund

# Bring in source and build artifacts.
COPY . .
RUN npm run build \
 && ./node_modules/.bin/esbuild server.ts \
      --bundle --platform=node --format=esm \
      --packages=external --outfile=server.js

########## RUNTIME STAGE ##########
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

# Production dependencies only (express, @google/genai, dotenv, ...).
COPY package.json package-lock.json* ./
RUN npm install --legacy-peer-deps --omit=dev --no-audit --no-fund \
 && npm cache clean --force

# Copy built frontend + bundled server from the build stage.
COPY --from=build /app/dist ./dist
COPY --from=build /app/server.js ./server.js

# Writable directory for the SQLite database (persistence mount point).
RUN mkdir -p /app/.data && chown -R node:node /app

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
