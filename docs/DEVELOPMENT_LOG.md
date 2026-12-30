# Development Log — `localscribe`

Chronological record of verified engineering steps, decisions, fixes, and commits on `main`.

---

## 2026-12-28 — Phase 1: Architecture & Design Approval
- Finalized zero-server client-only architecture (Audio / Mic / Short Video -> 16 kHz mono `Float32Array` -> Web Worker -> `@huggingface/transformers` -> WebGPU/WASM -> Cache API).
- Verified current npm/HF package availability (`@huggingface/transformers` 4.x line and `onnx-community/whisper-{tiny,base,small}.en` + `onnx-community/whisper-base`).
- Selected **Cloudflare Pages** (`$0`, unlimited static bandwidth, `public/_headers`), **minimal custom CSS**, and split encoder/decoder quantization defaults.
- Identified early COOP/COEP header requirement (`same-origin` + `credentialless`) for multi-threaded WASM fallback without breaking Hugging Face model fetches.

---

## 2026-12-29 — Phase 2: Environment & Project Setup

### Step 1 — Verify Local Toolchain
- Verified `/Users/mdamanalam/localscribe` (empty directory), Node `v26.5.0`, npm `11.17.0`, Git `2.54.0`, architecture `arm64`.

### Step 2 — Scaffold Vite + React + TypeScript
- Ran `create-vite v9.4.2` (`--template react-ts --no-interactive`).
- Template installed React `^19.3.1`, Vite `^8.4.5`, TypeScript `~7.1.2`, and **`oxlint` `^1.98.0`** (instead of ESLint). Keeping `oxlint` for fast, zero-bloat linting.
- `npm install` completed with `0 vulnerabilities`.

### Step 3 — Install ML & Test Dependencies
- Installed `@huggingface/transformers ^4.4.0` (runtime dependency).
- Installed `vitest ^5.1.2` and `@webgpu/types ^0.1.74` (dev dependencies).
- Noted npm 11 `allow-scripts` warnings for `fsevents`, `onnxruntime-node`, and `protobufjs`. Kept scripts unapproved because `localscribe` never runs Node native ONNX binaries.
- Inspected `tsconfig.app.json` and caught strict TypeScript 7 rules: `erasableSyntaxOnly: true` and `verbatimModuleSyntax: true`.

### Step 4 — Configure Vite Headers, Strict TypeScript & Baseline Commit
- Updated `package.json` with `typecheck`, `test`, and `test:watch` scripts.
- Updated `vite.config.ts` with `COOP: same-origin`, `COEP: credentialless`, `worker: { format: 'es' }`, and `build: { target: 'esnext' }`.
- Updated `tsconfig.app.json` to include `"@webgpu/types"` and `"tests"`.
- Cleaned `index.html` metadata with zero external fonts/CDNs.
- Verified `typecheck`, `lint`, and `build` passed.
- **Commit:** `adbc130` — `chore: scaffold localscribe with Vite, React, TS, transformers.js, and Vitest`

### Step 5 — Connect GitHub Remote & Push
- `gh` CLI not installed; linked `origin` manually to `https://github.com/Amankhan1009/localscribe.git`.
- Pushed `main` -> `origin/main` cleanly.

---

## 2026-12-29 — Phase 3: Pure Logic & Unit Tests First

### Step 6 — Model Registry & Input Guardrails
- Created `src/core/models.ts`, `src/core/guardrails.ts`, and `tests/guardrails.test.ts`.
- Caught & fixed two path typos (`src/core/model.ts` -> `src/core/models.ts`, `src/tests/guardrails.test.ts` -> `tests/guardrails.test.ts`).
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 6 files), `vitest run` (**12/12 passed** in 122 ms).
- **Commit:** `fab5167` — `feat(core): add Whisper model registry, input guardrails, and unit tests` (pushed to `origin/main`).

### Step 7 — Device Capability Checker
- Created `src/core/capabilities.ts` and `tests/capabilities.test.ts` using dependency injection (`buildCapabilityReport` pure function + `detectDeviceCapabilities` browser wrapper).
- Probes WebGPU adapter, `shader-f16` feature flag, WASM support, `crossOriginIsolated`, and storage quota safely inside `try/catch`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 8 files), `vitest run` (**18/18 passed** in 90 ms).
- **Commit:** `7a5791e` — `feat(core): add WebGPU/WASM capability checker and unit tests` (pushed to `origin/main`).

### Step 8 — Exporters & RTF Telemetry Math
- Created `src/core/exporters.ts`, `src/core/telemetry.ts`, `tests/exporters.test.ts`, and `tests/telemetry.test.ts`.
- Implemented integer-millisecond-first SRT timestamp rounding (prevents `59.9999 -> 00:00:59,1000`), `end: null` fallback, filename sanitization, and `NaN`/`Infinity`-safe `computeRtf`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 12 files), `vitest run` (**30/30 passed** in 102 ms).
- **Commit:** `d879feb` — `feat(core): add transcript exporters, RTF telemetry math, and unit tests` (pushed to `origin/main`).

### Documentation Organization (`docs/`)
- Kept `README.md` at repository root and organized the remaining 7 living docs cleanly inside `docs/` (`897b672`), added `docs/README.md` (`ae824aa`), and linked status directly from root `README.md` (`a642fac`).

---

## 2026-12-29 — Phase 4: Audio, Live Mic & Video-Audio Ingestion

### Step 9 — Audio & Short Video Decoding (`src/media/audioDecode.ts`)
- Implemented pre-decode file/video validation using `guardrails.ts`, best-effort `<video preload="metadata">` duration probing with guaranteed `URL.revokeObjectURL()` cleanup, `AudioContext.close()` in `finally`, fast-path copy for existing 16 kHz mono buffers, and `OfflineAudioContext` resampling to standalone `Float32Array`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 13 files), `vitest run` (**30/30 passed** in 95 ms), and `vite build` (65 ms).
- **Commit:** `d413a9b` — `feat(media): add safe audio and video-audio decoder to 16kHz mono PCM` (pushed to `origin/main`).
- **Docs Commit:** `4320fef` — `docs: record Phase 4 Step 9 (audioDecode.ts) completion`.

### Step 10 — Live Microphone Recorder (`src/media/micRecorder.ts`)
- Implemented `MicRecorderController` with cross-browser MIME probing (`audio/webm;codecs=opus` -> `audio/webm` -> `audio/mp4` -> `audio/ogg;codecs=opus`), pause/resume-accurate elapsed timer, 15-min auto-stop cap, friendly permission/hardware error mapping, async `'stop'` event flush before assembling `Blob`, and guaranteed `track.stop()` cleanup across all exit paths.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 14 files), `vitest run` (**30/30 passed** in 83 ms), and `vite build` (60 ms).
- **Commit:** `c83322a` — `feat(media): add MediaRecorder mic controller with guaranteed track cleanup` (pushed to `origin/main`).
- **Docs Commit:** `e51b578` — `docs: mark Phase 4 complete after Step 10 (micRecorder.ts)`.

---

## 2026-12-29 — Phase 5: Web Worker & On-Device Whisper Engine

### Step 11 — Typed Worker Protocol & Whisper Worker (`src/worker/`)
- Created `src/worker/protocol.ts` and `src/worker/whisper.worker.ts`.
- Configured `env.allowLocalModels = false`, `env.useBrowserCache = true`, split encoder/decoder dtypes with `shader-f16` downgrade (`fp16` -> `fp32`), automatic `webgpu` -> `wasm` fallback, `chunk_length_s: 30` / `stride_length_s: 5`, `return_timestamps: true`, pipeline `.dispose()`, and zero-RAM `content-length` Cache API measurement.
- Fixed one TypeScript index-signature error by passing an inline object literal for `dtype` instead of the named `WhisperComponentDtypes` interface.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 16 files), `vitest run` (**30/30 passed** in 89 ms), and `vite build` (61 ms).
- **Commit:** `ab4c133` — `feat(worker): add typed protocol and Whisper WebGPU/WASM web worker` (pushed to `origin/main`).
- **Docs Commit:** `bbbe201` — `docs: record Phase 5 Step 11 (whisper.worker.ts) completion`.

### Step 12 — Worker Client Wrapper (`src/worker/client.ts`)
- Implemented `WhisperWorkerClient` with lazy ES module worker initialization, `requestId` promise correlation, `status`/`progress` event callbacks, `Float32Array` clone before transferable `[audioCopy.buffer]` send (keeps main-thread audio reusable for model switching & benchmarking), crash/error cleanup, and instant cancellation via `worker.terminate()`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 17 files), `vitest run` (**30/30 passed** in 106 ms), and `vite build` (59 ms).
- **Commit:** `aa10c4e` — `feat(worker): add WhisperWorkerClient with transferable PCM and instant cancel` (pushed to `origin/main`).
- **Docs Commit:** `8b1a929` — `docs: mark Phase 5 complete after Step 12 (client.ts)`.

---

## 2026-12-29 — Phase 6: Production UI & Telemetry Panel

### Step 13 — Studio Styling & Core Components
- Replaced default Vite styles in `src/index.css` with minimal dark-studio CSS custom properties (system fonts only — zero external CDN requests).
- Created `src/components/CapabilityBanner.tsx`, `src/components/ModelControls.tsx`, and `src/components/TelemetryPanel.tsx`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 20 files), `vitest run` (**30/30 passed** in 100 ms), and `vite build` (59 ms).
- **Commit:** `2b145d0` — `feat(ui): add dark studio styles, capability banner, model controls, and telemetry panel` (pushed to `origin/main`).
- **Docs Commit:** `8274304` — `docs: record Phase 6 Step 13 UI components and styles`.

### Step 14 — Input Tabs, Transcript Exports & App Wiring
- Caught & restored empty `src/components/TelemetryPanel.tsx` file from Step 13.
- Created `src/components/InputTabs.tsx` (Audio / Live Mic / Short Video tabs, drag-and-drop, mic unmount cleanup) and `src/components/TranscriptView.tsx` (live search, copy, `.txt`/`.md`/`.srt`/`.json` downloads with delayed `URL.revokeObjectURL` for Safari).
- Wired complete app inside `src/App.tsx` with React 19 StrictMode-safe lazy worker ref, reusable decoded PCM for model switching, and graceful `AbortError` cancel handling.
- Verified `typecheck` (0 errors), `vitest run` (**30/30 passed** in 81 ms), `vite build` (**341 ms**), and `oxlint` (0 errors, 1 minor `react(purity)` warning on `new Date().toISOString()` in `src/App.tsx:212` — queued for quick fix).
- **Important production deploy catch from `vite build`:** Vite emitted `dist/assets/ort-wasm-simd-threaded.asyncify-AkdHdxrx.wasm` at **28.7 MB (`27.4 MiB`)**, which exceeds **Cloudflare Pages' 25 MiB per-file static asset limit**. Queued to resolve cleanly before Phase 9 deployment.
- **Commit:** `45729bf` — `feat(ui): wire input tabs, transcript exports, telemetry panel, and App shell` (pushed to `origin/main`).

### Step 15 — Render-Purity Fix & First Live M5 WebGPU Transcription Test
- Fixed the single `oxlint` `react(purity)` warning in `src/App.tsx` by storing `completedAtIso` in state upon transcription completion (verified `typecheck` 0 errors, `oxlint` 0 warnings/errors across 22 files, `vitest` **30/30 passed** in 85 ms).
- Tested live in Google Chrome on Apple Silicon M5 (`http://localhost:5173/`):
  - Capability banner verified green: **`WebGPU: Available`**, **`shader-f16: Yes`**, **`WASM Threads: Multi-threaded`**, **`Free Storage: 10240 MB`**, **`apple • metal-3`**.
  - After enabling Chrome microphone access in macOS System Settings, recorded an 18s live clip (`48000 Hz / 1ch -> 16 kHz mono`) with `onnx-community/whisper-base.en` (`WebGPU`, `enc:fp16 / dec:q4`):
    - **Cold Load Time:** `17.24 s`
    - **Inference Time:** `1.25 s`
    - **Real-Time Factor:** **`0.07x (14.9x real-time)`**
    - **Cache Size:** **`165.6 MB`**
    - Produced 6 clean timestamped segments; mic returned cleanly to `00:00 Ready`.
- **Offline verification (Chrome DevTools Network set to `Offline`):**
  - **Warm Load Time:** **`1.08 s`** (down from `17.24 s` cold)
  - **Inference Time:** **`473 ms`** on a `00:10` live mic recording
  - **Real-Time Factor:** **`0.05x (22.0x real-time)`**
  - **Cache Size:** **`165.6 MB`**
  - Verified note: DevTools Network filter box still had `research` typed in — remember to clear the filter box for the final README proof screenshot.
  - Qualitative note: `base.en` misheard technical term *"retrieval-augmented generation"* as *"rate-trivial augmented generation"* (ideal comparison prompt when benchmarking `small.en` in Phase 8!).
- **Commit:** `426e02e` — `docs(bench): record real M5 WebGPU cold/warm offline transcription results`.

### Step 16 — Strict CSP, Security Headers & jsDelivr Verification (`public/_headers`)
- Created `public/_headers` with `COOP: same-origin`, `COEP: credentialless`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`, and strict CSP (`'wasm-unsafe-eval'`, Hugging Face origins only).
- Verified `dist/_headers` (`621 B`) copied by `vite build` (327 ms).
- Verified `cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.asyncify.wasm` returns **`HTTP/2 200`** with `CORS: *`, `CORP: cross-origin`, and 1-year `immutable` cache — unblocking `$0` Cloudflare Pages hosting!
- **Commit:** `362efb0` — `chore(security): add strict CSP, COOP/COEP, and security headers` (pushed to `origin/main`).
- **Docs Commit:** `8948240` — `docs: record strict CSP headers and verified jsDelivr WASM resolution`.

### Step 17 — Externalize Pinned ORT WASM Runtime (`dist/` < 1 MB)
- Updated `src/worker/whisper.worker.ts` to set `env.useWasmCache = true` and `wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'`.
- Added `stripBundledOrtWasm()` Vite build plugin in `vite.config.ts` to remove the duplicate `27.4 MiB` `.wasm` file from `dist/assets/`.
- Updated `public/_headers` CSP to allow `https://cdn.jsdelivr.net` in `script-src` and `connect-src`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 22 files), `vitest run` (**30/30 passed** in 100 ms), and `vite build` (**141 ms**).
- **`dist/assets/` total dropped to ~852 KB:** `index-*.css` (`6.3 KB`), `index-*.js` (`248 KB`), `whisper.worker-*.js` (`598 KB`).
- **Commit:** `bbb3638` — `chore(build): externalize pinned ORT WASM via jsDelivr for Cloudflare Pages` (pushed to `origin/main`).

---

## 2026-12-29 — Phase 9: CI/CD & Production Deployment

### Step 18 — Multi-Job GitHub Actions CI (`.github/workflows/ci.yml`)
- Created GitHub Actions workflow pinned to Node `22` (matching `vite`, `oxlint`, and `vitest@5` `engines.node` requirements), least-privilege `permissions: contents: read`, and `concurrency` (`cancel-in-progress: true`).
- Split into 4 clear named jobs for fast pinpoint diagnostics: `Typecheck`, `Lint`, `Unit Tests` (parallel) -> `Build & Cloudflare Guard` (`needs: [typecheck, lint, test]`, asserts `dist/_headers` exists and no file exceeds 25 MiB).
- **Commits:** `19052e1`, `3d2a1d7` — pushed to `origin/main`.
- **Docs Commit:** `aa481f4` — `docs: record 4-job GitHub Actions CI workflow`.

### Step 19 — Live `$0` Cloudflare Deployment & Header Verification
- Deployed `main` via **Cloudflare Workers Static Assets** (`Build #4ce8507f`, Node `22.24.0`, `2s` build, `$0` static requests).
- Enabled public Production route: **`https://localscribe.amankhan34356.workers.dev`** (left Cloudflare Zero Trust Access OFF to preserve zero-login access).
- Verified via `curl -sI`: **`HTTP/2 200`** with all 7 security/isolation headers active (`CSP`, `COOP: same-origin`, `COEP: credentialless`, `Permissions-Policy`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`).
- Verified live HTTPS transcription and true Wi-Fi-OFF offline recording/transcription on `https://localscribe.amankhan34356.workers.dev` (Chrome, Apple Silicon M5 WebGPU).

### UI Redesign & Audio Playback / WAV Download
- Redesigned UI into a calm 2-column desktop studio (`52px` top bar, `332px` control rail, editorial transcript canvas) with warm neutral light/dark palette (`prefers-color-scheme`), tabular monospace timestamps, and collapsible `System` / `Run details` tables.
- Added pure 16-bit PCM WAV encoder (`src/media/wavEncode.ts` + 3 unit tests in `tests/wavEncode.test.ts`), `AudioPlayerBar.tsx` with local playback + `Download audio` / `Download WAV`, guaranteed `URL.revokeObjectURL()` cleanup, and clickable transcript timestamps that seek playback directly.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 25 files), `vitest run` (**33/33 passed** in 110 ms), and `vite build` (**150 ms**, ~859 KB `dist/assets/`).

---

## 2026-12-30 — Phase 8 Benchmarks & Smooth Progress Fix
- Completed standardized 4-model WebGPU benchmark on live production (`localscribe-benchmark.wav`, `00:24`) and recorded honest results + caveats in `docs/BENCHMARKS.md`.
- Fixed jagged/jumpy multi-file download progress bar:
  - Replaced single-file overwrite with byte-weighted `Map<string, FileProgressEntry>` aggregation + monotonic non-backtracking smoothing + `80 ms` throttle in `src/App.tsx`.
  - Stacked progress layout vertically in `src/components/ModelControls.tsx` so `%` never truncates, added smooth CSS easing + indeterminate sliding bar during shader compile/inference (`src/index.css`), dimmed existing transcript slightly during re-runs, clarified `total` cache label, and fixed dropzone `MB`/`min` orphan wrap (`\u00A0`).
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 25 files), `vitest run` (**33/33 passed** in 83 ms), and `vite build` (**149 ms**).

### Phase 10 — Final Model Polish & v1.0.0 Launch Prep
- Added opt-in `onnx-community/whisper-large-v3-turbo` (`enc:fp16 / dec:q4`), upgraded `tiny-en` WebGPU encoder from `fp32` to `fp16` (verified `encoder_model_fp16.onnx` exists), and fixed `AudioContext({ sampleRate: 16000 })` double-resampling.
- Measured live production results on `localscribe-benchmark.wav` (`00:24`, M5 WebGPU):
  - `tiny-en` (`fp16 / q4`): **`618 ms` (`0.03x / 38.9x real-time`)** — **27% faster** than `fp32` (`844 ms`).
  - `large-v3-turbo` (`fp16 / q4`): **`3.43 s` (`0.14x / 7.0x real-time`)**, `309.22 s` cold load, **`~1.45 GB`** cache delta, **~98% word accuracy** with exact `WebGPU`, `ONNX Runtime`, `Whisper`, `TypeScript`, and sentence punctuation.
- Shortened `large-v3-turbo` dropdown label to `Large v3 Turbo` and updated its warning with the real measured `~1.5 GB` download cost.
- Finalized root `README.md` and `docs/` for `v1.0.0`.
- Added manual Light/Dark theme toggle in the top bar (strict-CSP safe — no inline `<script>`), persisted in `localStorage` under `localscribe-theme` with OS `prefers-color-scheme` fallback.
- **Commit:** `9c50be0` — `feat(ui): add CSP-safe light/dark toggle and finalize v1.0.0 docs`.

### Phase 11 (v1.5) — Opt-In On-Device Notes & Offline App-Shell Service Worker
- Created `src/core/notes.ts` + `tests/notes.test.ts` (6 tests), `src/worker/notes.worker.ts`, `src/worker/notesClient.ts`, and `src/components/NotesPanel.tsx` using verified `onnx-community/Qwen2.5-0.5B-Instruct` (`q4f16` on WebGPU+`shader-f16`, `q4` fallback) inside its own dedicated Web Worker so Whisper remains untouched.
- Added `public/sw.js` and registered it only under `import.meta.env.PROD` in `src/main.tsx` for offline app-shell reloads without intercepting Hugging Face or jsDelivr caches.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 31 files), `vitest run` (**39/39 passed** in 103 ms), and `vite build` (**176 ms**, `dist/` ~1.5 MB).

### Post-v1.5 Live End-to-End QA Audit & Polish (`v1.5.1`)
- Audited live deployment (`https://localscribe.amankhan34356.workers.dev`) in Chrome (`159.0.0.0`, macOS M5):
  - **0 console errors / warnings / CSP violations** across entire session.
  - Strictly same-origin initial load (`5/5` requests); `/sw.js` active and activated; `crossOriginIsolated === true`; `navigator.gpu` (`apple • metal-3`, `shader-f16: true`).
  - Light/Dark toggle, all 3 input tabs, all 5 Whisper presets + `Large v3 Turbo` warning, `System`/`Run details` disclosures, and **v1.5 `Qwen2.5-0.5B-Instruct` worker** (`notes.worker`, `5%` / `45.3 MB / 934.7 MB · 4/6 files`, clean `Cancel`) all passed.
- Fixed real issues caught by the audit:
  - **Mobile header overlap at `390×844`:** hid `.status-adapter`, `.status-local-label`, and `.notes-model-meta` on narrow screens (`<= 640px`).
  - **WCAG AA contrast:** darkened light `--ink-tertiary` (`#87877f -> #66665e`) and brightened dark `--ink-tertiary` (`#75756d -> #94948a`).
  - **Honest v1.5 LLM size & limit:** added measured **`~935 MB one-time download`** warning and `maxLength={12000}` on `#notes-input`.
  - **Cache unit consistency:** reused `formatBytes(cacheSizeBytes)` in `TelemetryPanel.tsx` (`2.1 GB` instead of `2190.8 MB`).
- Captured clean desktop Light & Dark screenshots into `docs/assets/` and embedded them in root `README.md`.
- Verified `typecheck` (0 errors), `oxlint` (0 warnings/errors, 31 files), `vitest run` (**39/39 passed** in 104 ms), and `vite build` (**191 ms**).

### Post-v1.5.1 Live Verification & Qwen2.5 Loop Fix (`v1.5.2`)
- Verified `v1.5.1` live (`https://localscribe.amankhan34356.workers.dev`):
  - **Mobile header (`390×844`):** **PASS** (zero overlap, `.status-adapter` / `.status-local-label` / `.notes-model-meta` hidden, single crisp line).
  - **WCAG AA contrast:** **PASS** across all measured subtle labels in both Light (`5.35:1–5.79:1`) and Dark (`5.64:1–6.02:1`).
  - **Cache units & console:** **PASS** (`2.1 GB` unified everywhere, `maxLength=12000`, `0` console/CSP errors).
  - **End-to-end `Qwen2.5-0.5B-Instruct` pipeline:** **PASS** (`934.7 MB` downloaded, `170.28 s` load, `5.84 s` gen, `Release LLM memory` worked cleanly) — **BUT caught a severe repetition loop** on `WEBGPU (q4f16)` with greedy decoding (`do_sample: false`).
- Fixed the repetition loop & tiny caret bug:
  - Switched `resolveNotesDtype()` to `q4` (avoiding `q4f16` fp16 drift on Metal WebGPU), enabled `do_sample: true`, `temperature: 0.3`, `top_p: 0.9`, `repetition_penalty: 1.18`, `max_new_tokens: 280` in `src/worker/notes.worker.ts`, and stripped trailing `<|im_end|>` in `extractAssistantContent()`.
  - Fixed `.disclosure-chevron` rotation by adding `display: inline-block` in `src/index.css`.
