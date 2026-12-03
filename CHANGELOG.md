# Changelog

All notable changes to SmartCLIP are documented here.
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
versioning follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.4.0] - 2026-12-03
### Fixed
- **Keyframe markers** now render clearly on the preview timeline: larger,
  distinct violet diamonds with a border and higher z-index, and a taller track,
  so every marked keyframe is visible (previously they were tiny and the same
  color as the Out marker, making additions easy to miss).

### Added
- **Video Track** floating window: a full-width source timeline with draggable
  Trim In/Out handles, playhead scrubbing, cut-point ticks, and keyframe markers.
- **Cut**: split the In–Out region at the playhead into segments; each segment
  can be previewed or rendered straight into the Koleksi Clip; remove or clear
  individual cuts.
- **Trim**: adjust In/Out by dragging the track handles or via Trim In / Trim Out
  buttons (cut points outside the trimmed range are pruned automatically).
- **Active Speaker Detection + auto reframe**: new `/api/ai/active-speaker`
  endpoint (Gemini + OpenAI-compatible with model fallback) detects the currently
  speaking person per sampled frame; the app builds speaker-tracking crop
  keyframes (hold-on-gap, switch on speaker change) over the selected In–Out
  region so the portrait framing follows the active speaker. Triggered from the
  Video Track window.

### Changed
- `sampleFramesForTracking` accepts an optional `[regionStart, regionEnd]` window.
- Clip rendering is shared by the Koleksi Clip panel and Video Track segments.

## [0.3.0] - 2026-12-03
### Added
- **Mark In / Mark Out**: set the clip start and end directly from the playhead
  with dedicated **In** / **Out** buttons on the preview transport bar, keeping
  the opposite point fixed (standard NLE behavior).
- Keyboard shortcuts: press **I** for Mark In and **O** for Mark Out (ignored
  while rendering/clipping or when typing in a field).
- The selected In/Out range is visualized as a highlighted band with edge
  markers on the main timeline scrubber.

### Changed
- The "Koleksi Clip" panel buttons are relabeled from "Mulai/Akhir" to
  **Mark In / Mark Out** and share the same handlers as the preview.

## [0.2.0] - 2026-12-03
### Added
- **Preview volume control** on the video stage: mute toggle + volume slider for
  imported videos (auto-disabled for the silent demo scene).
- **Clip & Save**: select a source timeframe (start + duration, or set start/end
  from the playhead) and render only that window as a vertical clip using the
  current crop + subtitle settings.
- **Koleksi Clip** floating window + navbar entry listing saved clips.
- **Clip preview before download**: each clip card has an inline video player, a
  Download button, a "load settings into editor" (Edit) action for further
  refinement, and Delete.
- New types: `ClipRecord` and `ClipSettingsSnapshot`.

### Changed
- `renderVerticalVideo` now accepts an optional `[clipStart, clipEnd]` source
  window; full-video export behavior is unchanged when the parameters are omitted.

## [0.1.0] - 2026-12-03
### Added
- **Docker packaging**: multi-stage `Dockerfile` (Node 22 slim) that builds the
  Vite frontend and bundles the Express server with esbuild; non-root runtime,
  healthcheck, and a persistent `/app/.data` volume.
- `.dockerignore` to keep the build context lean and out of secrets.
- `package-lock.json` for reproducible container builds.
- **GitHub Actions CI** (`.github/workflows/docker.yml`): on push to `main` and
  `v*.*.*` tags, builds the image and pushes to Docker Hub with dynamic tags
  (`latest`, `sha-<githash>`, and semver on release tags).
- `docker-compose.yml` (build on host) and `docker-compose.deploy.yml`
  (pull the CI-published image) for VPS deployment.
- **aaPanel deployment guide** and general `DEPLOY.md`: Docker Compose steps,
  Nginx reverse proxy + Let's Encrypt HTTPS, and the required
  `client_max_body_size` / proxy timeout settings for large AI request bodies.

### Fixed
- **SPA fallback on Express 4**: `server.ts` used the Express 5 wildcard name
  `'*splat'`, which 404'd on non-root paths under the installed Express 4.
  Changed to `'*'` so refreshing any path serves the app.

## [0.0.1] - 2026-12-03
### Added
- Initial SmartCLIP project structure: React 19 + Vite + Tailwind 4 studio with
  AI Smart Cropping, word-by-word subtitles, client-side Canvas + MediaRecorder
  export, Express + SQLite backend, and Gemini / OpenAI-compatible AI providers.

[Unreleased]: https://github.com/kornetkarawang/SmartCLIP/commits/main
[0.4.0]: https://github.com/kornetkarawang/SmartCLIP/commits/main
[0.3.0]: https://github.com/kornetkarawang/SmartCLIP/commits/main
[0.2.0]: https://github.com/kornetkarawang/SmartCLIP/commit/7bf3866
[0.1.0]: https://github.com/kornetkarawang/SmartCLIP/commit/5a05b29
[0.0.1]: https://github.com/kornetkarawang/SmartCLIP/commit/ff0bc91
