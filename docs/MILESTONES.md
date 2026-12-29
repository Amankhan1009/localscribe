# Milestones — `localscribe`

A phase is marked complete **only** after real verification (tests/build/browser output) and Git commit/push.

- [x] **Phase 1 — Architecture & Design Approval**
  - End-to-end architecture, threat model, package/model verification, hosting choice (`Cloudflare Pages`), and CSS strategy approved.
- [x] **Phase 2 — Environment & Project Setup** (`adbc130`)
  - Toolchain verified (Node `v26.5.0`, npm `11.17.0`, Git `2.54.0`, `arm64`).
  - Vite 8 + React 19 + TypeScript 7 + `oxlint` + `@huggingface/transformers` + `vitest` + `@webgpu/types` installed.
  - COOP/COEP headers & ES module worker build configured.
  - GitHub remote `origin` linked and pushed.
- [x] **Phase 3 — Pure Logic & Unit Tests First** (`fab5167`, `7a5791e`, `d879feb`)
  - `src/core/models.ts` + `src/core/guardrails.ts` + `tests/guardrails.test.ts` (12 tests)
  - `src/core/capabilities.ts` + `tests/capabilities.test.ts` (6 tests)
  - `src/core/exporters.ts` + `src/core/telemetry.ts` + `tests/exporters.test.ts` (7 tests) + `tests/telemetry.test.ts` (5 tests)
  - Total verified: **30/30 Vitest tests**, `tsc -b --noEmit` 0 errors, `oxlint` 0 warnings/errors.
- [x] **Phase 4 — Audio, Live Mic & Video-Audio Ingestion** (`d413a9b`, `c83322a`)
  - [x] `src/media/audioDecode.ts` (`d413a9b`) — audio + short video -> 16 kHz mono `Float32Array`, codec/no-audio errors, `AudioContext.close()` & `URL.revokeObjectURL()` cleanup.
  - [x] `src/media/micRecorder.ts` (`c83322a`) — `MediaRecorder` start/pause/resume/stop, timer, permission handling, guaranteed `track.stop()`.
  - Verified: **30/30 Vitest tests**, `tsc -b --noEmit` 0 errors, `oxlint` 0 warnings/errors (14 files), `vite build` (60 ms).
- [x] **Phase 5 — Web Worker & On-Device Whisper Engine** (`ab4c133`, `aa10c4e`)
  - [x] `src/worker/protocol.ts` & `src/worker/whisper.worker.ts` (`ab4c133`) — typed protocol, `@huggingface/transformers` pipeline, WebGPU -> WASM fallback, `shader-f16` guard, progress streaming, chunked timestamps, `.dispose()`, clear cache.
  - [x] `src/worker/client.ts` (`aa10c4e`) — main-thread worker manager with cloned transferable `ArrayBuffer` transfer and instant `worker.terminate()` cancel.
  - Verified: **30/30 Vitest tests**, `tsc -b --noEmit` 0 errors, `oxlint` 0 warnings/errors (17 files), `vite build` (59 ms).
- [x] **Phase 6 — Production UI & Telemetry Panel** (`2b145d0`, `45729bf`)
  - [x] `src/index.css`, `CapabilityBanner.tsx`, `ModelControls.tsx`, `TelemetryPanel.tsx` (`2b145d0`, `45729bf`) — minimal accessible studio UI, zero external fonts.
  - [x] `InputTabs.tsx`, `TranscriptView.tsx`, and `App.tsx` (`45729bf`) — all 3 input modes, searchable transcript + `.txt`/`.md`/`.srt`/`.json` exports, full live worker integration.
  - Verified: `typecheck` 0 errors, `vitest` **30/30**, `vite build` **341 ms** (`whisper.worker` bundled!).
  - Open polish before deploy: fix 1 `oxlint` `react(purity)` warning in `src/App.tsx:212`, and handle **28.7 MB** bundled `.wasm` file vs Cloudflare Pages 25 MiB per-file limit.
- [ ] **Phase 7 — Privacy Hardening, Offline Mode & Real Verification** *(Next — start with live `npm run dev` test!)*
  - Strict CSP & security headers (`public/_headers`), optional offline PWA/Service Worker shell, real DevTools Network-tab zero-upload test, Airplane Mode test, error recovery checks.
- [ ] **Phase 8 — Real Cross-Model / Cross-Backend Benchmarking**
  - Populate `docs/BENCHMARKS.md` with measured M5 WebGPU vs. WASM load time, inference time, RTF, cache size, and accuracy notes.
- [ ] **Phase 9 — Testing, CI/CD & `$0` Production Deployment**
  - `.github/workflows/ci.yml` (`typecheck`, `lint`, `test`, `build`).
  - Deploy to Cloudflare Pages (`$0` static), verify live HTTPS headers, mic permission, and offline reload.
- [ ] **Phase 10 — Documentation & Public Launch Prep**
  - Update `README.md` and `docs/` with real live URL, screenshots, measured benchmark table, and launch summary.
- [ ] **Phase 11 — Optional v1.5 On-Device Notes & Action Items**
  - Opt-in local quantized LLM summary/action-items extraction inside a Web Worker (only after v1 is live & verified).
