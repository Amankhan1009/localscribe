# `localscribe` — Complete Plain-English Project & Interview Guide

> **Personal Reference Only:** This document is a personal study and interview-prep guide for the repository author — **not** official public product documentation. For public-facing overview and technical docs, start at the root [`README.md`](../README.md) or [`docs/README.md`](./README.md).

> **Use this doc anytime** you need to explain `localscribe` out loud — to a friend, a recruiter, a hiring manager, a technical interviewer, or an ML/WebGPU expert. Everything is written in **simple, memorable words** using **100% real, verified facts and numbers** from this repo.

- **Live App:** https://localscribe.amankhan34356.workers.dev
- **Source Code:** https://github.com/Amankhan1009/localscribe
- **Releases:** `v1.0.0` (core studio), `v1.0.1` (Light/Dark toggle), `v1.5.0` (on-device Qwen2.5 notes + offline shell), `v1.5.1` (QA fixes + screenshots)
- **Server Cost:** **$0 forever** (zero backend, zero database, zero API keys)

---

## 1. The 3 Ways to Pitch `localscribe`

### A. To a Normal Person (15 seconds)
> *"Normally, when you turn a voice recording or video into text, websites upload your private file to their servers and charge you money. I built **localscribe** — you open one link, it downloads a tiny AI brain into your browser once, and after that it turns your audio, microphone, or video into text **right on your laptop**. You can literally turn off Wi-Fi and it still works — private, free, no login, no server."*

### B. To a Recruiter / Hiring Manager (45 seconds)
> *"I built and shipped **localscribe**, a zero-server, offline-first speech-to-text web app that runs OpenAI's Whisper models directly on the user's GPU inside the browser using WebGPU — with automatic CPU/WebAssembly fallback. It supports audio files, live microphone recording, and short video audio extraction, includes in-page playback with clickable timestamps, exports `.txt`/`.md`/`.srt`/`.json`, and even has an opt-in local LLM (`Qwen2.5-0.5B-Instruct`) for summarizing transcripts into notes and action items. It's tested with 39 Vitest unit tests, a 4-job GitHub Actions CI pipeline, strict CSP/COOP/COEP security headers, and runs on Cloudflare static hosting for **$0 server cost forever**."*

### C. To an Industry Expert / Senior Engineer (60 seconds)
> *"`localscribe` is a static React 19 + TypeScript 7 + Vite 8 studio running quantized `onnx-community` Whisper models and an optional `Qwen2.5-0.5B-Instruct` model inside **two separate ES module Web Workers** via `@huggingface/transformers` v4 and pinned `onnxruntime-web@1.31.1`. It probes `navigator.gpu` + `shader-f16` + `crossOriginIsolated` + storage quota upfront, decodes directly at `16 kHz` with guaranteed `AudioContext`/`MediaStreamTrack`/`ObjectURL` cleanup, transfers cloned `Float32Array` buffers so users can re-run models seamlessly, implements true abort via `worker.terminate()`, uses `COOP: same-origin` + `COEP: credentialless` for `SharedArrayBuffer` threaded WASM without breaking HF fetches, externalizes the 27.4 MiB ORT WASM binary to stay under Cloudflare's 25 MiB limit while keeping offline cache parity via `env.useWasmCache`, and hits **30.4× real-time** on Apple Silicon M5 WebGPU with `whisper-base.en` (`fp16/q4`)."*

---

## 2. The Problem & Who Uses It

**Problem:** Speech-to-text apps usually have three bad trade-offs:
1. **Privacy risk:** Private interviews, therapy notes, legal calls, and medical recordings get uploaded to someone else's cloud.
2. **Cost & paywalls:** Cloud GPU APIs cost money per minute, forcing subscriptions, logins, and usage caps.
3. **Setup friction:** Local Python tools (`whisper.cpp`, PyTorch) require installs, CLI commands, and technical skills.

**Promise:**
> **Open one link -> zero install -> zero login -> zero upload -> works offline -> free forever.**

**Who benefits:**
- **Journalists & researchers** transcribing sensitive interviews without cloud uploads.
- **Students** turning lectures and voice memos into searchable notes with zero caps.
- **Doctors, lawyers, therapists & HR teams** handling confidential audio on-device.
- **Creators & developers** generating clean `.srt` subtitles instantly with no watermarks or accounts.

---

## 3. How the Whole App Works (The "Kitchen" Analogy)

Think of the browser like a **restaurant**:
- **Main UI Thread** = the **waiter** (takes clicks, shows transcript, plays audio). It must **never** freeze.
- **Web Worker (`whisper.worker.ts`)** = the **chef in a back kitchen** (downloads the AI model, runs heavy Whisper math on the GPU/CPU).
- **Second Web Worker (`notes.worker.ts`)** = a **separate pastry chef** (optional `Qwen2.5-0.5B` LLM for turning transcripts into notes/action items — keeping Whisper loaded and untouched).
- **Browser Cache API (`transformers-cache`)** = the **pantry** (stores downloaded AI weights on disk so you don't download them twice, even offline).
- **Service Worker (`public/sw.js`)** = the **building copy** saved on your device so even **reloading the webpage** works with Wi-Fi off.

### Exact Step-by-Step Flow
1. **Check the device (`src/core/capabilities.ts`):**
   - Checks WebGPU (`navigator.gpu.requestAdapter()`), **`shader-f16`** support, WebAssembly, `crossOriginIsolated` (multi-threaded WASM), and free browser storage quota.
   - Recommends `Base (English)` on WebGPU, or downgrades to `Tiny (English)` on WASM/low storage.
2. **Take input locally (`src/components/InputTabs.tsx` + `src/media/`):**
   - **Audio file:** `.wav`, `.mp3`, `.m4a`, `.webm` (max `100 MB` / `30 min`).
   - **Live microphone:** `MediaRecorder` with start/pause/resume/stop, accurate paused-aware timer, 15-min auto-stop, friendly permission error messages, and cross-browser MIME probing (`webm/opus` -> `webm` -> `mp4` -> `ogg`).
   - **Short video:** `.mp4`, `.mov`, `.webm` (max `150 MB` / `10 min`) — extracts **only the audio track** locally; never decodes video frames.
3. **Validate BEFORE spending RAM (`src/core/guardrails.ts`):**
   - Checks file extension **and** MIME type (while tolerating empty OS MIME on `.m4a`/`.mov` and `video/webm` for audio recordings).
   - Rejects 0-byte, oversized, non-finite (`NaN`/`Infinity`), and over-duration files *before* decoding explodes memory.
4. **Decode to exact Whisper format (`src/media/audioDecode.ts`):**
   - Whisper only understands **16 kHz mono raw audio (`Float32Array`)**.
   - Opens `AudioContext({ sampleRate: 16000 })` (avoids unnecessary `16 -> 48 -> 16 kHz` double resampling!) and uses `OfflineAudioContext` if mixing/resampling is still needed.
   - Always runs `audioContext.close()`, clears video `<video>` src, and calls `URL.revokeObjectURL()` in `finally` blocks.
5. **Create playable & downloadable audio (`src/media/wavEncode.ts`):**
   - For uploaded audio files: plays/downloads the **original file**.
   - For mic recordings and video-extracted audio: encodes a **universal 16-bit PCM `.wav`** (44-byte RIFF/WAVE header). *Why?* Because Chrome's raw `MediaRecorder` `.webm` blobs often lack duration metadata, which breaks `<audio>` scrubbing/seeking!
6. **Send audio to the Whisper Worker (`src/worker/client.ts` -> `src/worker/whisper.worker.ts`):**
   - Clones the `Float32Array` *before* passing it as a **Transferable `ArrayBuffer`** (`[audioCopy.buffer]`). *Why?* Transferring detaches (empties) the buffer for zero-copy speed; cloning first keeps the original PCM on the main thread so users can **re-run the exact same clip on another model** without re-uploading!
   - Worker checks Browser Cache API (`transformers-cache`), loads the model with `env.allowLocalModels = false`, `env.useBrowserCache = true`, `env.useWasmCache = true`.
   - Uses **split quantization** (e.g., `encoder_model: fp16`, `decoder_model_merged: q4` on WebGPU; `q8 / q8` on WASM).
   - Runs chunked transcription (`chunk_length_s: 30`, `stride_length_s: 5`, `return_timestamps: true`).
   - Falls back automatically from WebGPU to WASM if WebGPU throws, and downgrades `fp16` -> `fp32` if `shader-f16` is missing.
7. **Show transcript, playback & exports (`src/components/TranscriptView.tsx`, `src/core/exporters.ts`):**
   - Searchable timestamped lines; **clicking any timestamp jumps & plays the audio** right at that second.
   - One-click **Copy**, **`.txt`**, **`.md`**, **`.srt`**, and **`.json`** exports (with safe filename sanitization and delayed `URL.revokeObjectURL` so Safari doesn't cancel downloads).
8. **Optional v1.5 Notes & Action Items (`src/core/notes.ts`, `src/worker/notes.*`, `src/components/NotesPanel.tsx`):**
   - Opt-in **`onnx-community/Qwen2.5-0.5B-Instruct`** (`q4` with `repetition_penalty: 1.18`, `temperature: 0.3` to prevent degeneration loops) in its **own separate worker**.
   - Works on either the **current transcript** or **pasted private text** (capped at `12,000` chars).
   - Outputs grounded Markdown (`## Summary`, `## Key Points`, `## Action Items`) with Copy/Export `.md` and a **`Release LLM memory`** button to free VRAM immediately.

---

## 4. Every Smart Engineering Decision (Easy to Remember for Interviews!)

| Decision | Simple "Why" |
| :--- | :--- |
| **Pure static app (no FastAPI/backend)** | Zero uploads, zero cold starts, **$0 hosting forever**, infinite horizontal scaling on CDN edge. |
| **Pure `src/core/` separated from React/DOM** | Just like separating business logic from FastAPI routes — lets Vitest run **39 unit tests in ~100 ms** in Node without a browser. |
| **Two separate Web Workers (Whisper + Notes LLM)** | Keeps UI smooth at 60 fps **and** lets you cancel/dispose the Notes LLM without kicking Whisper out of GPU memory. |
| **Split quantization (`enc: fp16 / dec: q4`)** | The encoder hears the audio (needs higher accuracy); the decoder writes text (compresses well to 4-bit). Best accuracy-per-MB trade-off. |
| **`Cancel` uses `worker.terminate()`** | You can't easily stop a single ONNX/WebGPU shader halfway from JS. Killing the worker thread stops it **immediately** and frees RAM/VRAM; the next run respawns a fresh worker and loads from cache. |
| **`COOP: same-origin` + `COEP: credentialless`** | Browsers disable `SharedArrayBuffer` (needed for multi-threaded WASM) unless cross-origin isolated. `credentialless` enables it **without** breaking Hugging Face downloads that omit CORP headers. |
| **`'wasm-unsafe-eval'` instead of `'unsafe-eval'`** | Lets ONNX Runtime compile WebAssembly while still blocking dangerous JavaScript `eval()`. |
| **Pinned `onnxruntime-web@1.31.1` via jsDelivr + Vite strip plugin** | Cloudflare rejects single files over **25 MiB**; Vite originally emitted a **27.4 MiB** `.wasm` file! Externalizing the exact pinned version shrank `dist/` to **~1.5 MB**, and `env.useWasmCache = true` still caches it offline. |
| **No `onnxruntime-node` post-install scripts approved** | npm 11 warned on `allow-scripts`. Because `localscribe` runs 100% in the browser, leaving Node native post-install scripts unapproved shrinks the supply-chain attack surface. |
| **Zero external fonts / analytics** | System font stack loads in 0 ms, works offline, and never leaks user IPs to Google Fonts or trackers. |
| **CSP-safe Light/Dark toggle** | No inline `<script>` in `index.html` (our CSP forbids `'unsafe-inline'` scripts!). Uses React state + `localStorage` + `data-theme` attribute. |
| **Production-only Service Worker (`/sw.js`)** | Registered only under `import.meta.env.PROD` so local Vite dev HMR never gets stale-cached. Strictly same-origin so it never touches HF/jsDelivr weight caches. |
| **Zero-RAM cache measurement** | Reads `content-length` headers inside `'transformers-cache'` instead of calling `response.blob()`, which would load hundreds of MB into RAM just to count bytes. |
| **Honest `tiny-en` `fp16` fix & `large-v3-turbo` warning** | Data proved `tiny-en` `fp32` was slower than `base-en` `fp16`! Switching `tiny-en` to `fp16` made it **27% faster**. And measuring `large-v3-turbo` proved it's `~1.45 GB` (~5 min cold), so we warn users honestly upfront. |

---

## 5. Every Real Bug We Hit & Fixed (Gold for "Tell Me About a Tough Bug" Questions!)

1. **Cloudflare 25 MiB static asset blocker (`27.4 MiB` `.wasm`)**
   - *Symptom:* `vite build` emitted `ort-wasm-simd-threaded.asyncify-*.wasm` at `28.7 MB` (`27.4 MiB`).
   - *Fix:* Checked `node_modules/@huggingface/transformers/package.json` (found pinned `onnxruntime-web@1.31.1`), verified jsDelivr served it with `HTTP/2 200` + `CORP: cross-origin` + `immutable`, pointed `env.backends.onnx.wasm.wasmPaths` to that exact pinned URL, enabled `env.useWasmCache = true`, wrote a Vite `generateBundle` plugin to strip the duplicate `.wasm`, and added a **25 MiB guard inside GitHub Actions CI** so it can never regress.
2. **Jumpy multi-file download progress bar (`100% -> 12% -> 4%`)**
   - *Symptom:* Progress snapped backwards, text clipped off the `%`, and UI stuttered.
   - *Fix:* `@huggingface/transformers` downloads 5–7 files in parallel. Replaced single-value overwrite with a **byte-weighted `Map`**, monotonic smoothing (`Math.max`), **80 ms throttle**, stacked vertical layout, and a sliding **indeterminate bar** for shader compile / inference.
3. **Unnecessary `16 kHz -> 48 kHz -> 16 kHz` double resample**
   - *Symptom:* UI showed `48000 Hz` even for a `16 kHz` WAV file.
   - *Fix:* macOS `new AudioContext()` defaults to `48 kHz`. Passed `new AudioContext({ sampleRate: 16000 })` (with safe fallback) to decode directly at Whisper's sample rate.
4. **Slow `tiny-en` anomaly (`844 ms` vs `base-en` `791 ms`)**
   - *Symptom:* Tiny was slower than Base on Apple Silicon!
   - *Fix:* `tiny-en` was configured with `enc: fp32` while `base-en` used `enc: fp16`. Verified `encoder_model_fp16.onnx` exists on Hugging Face and switched it to `fp16` -> inference dropped **27%** to **`618 ms` (38.9× real-time)**.
5. **SRT `00:00:59,1000` carry-rounding bug**
   - *Fix:* Always round total seconds to **integer milliseconds first** (`Math.round(clamped * 1000)`), then divide into hours/minutes/seconds/ms.
6. **React 19 StrictMode killing the Web Worker**
   - *Fix:* StrictMode runs mount -> cleanup -> mount in dev. Used lazy `getClient()` and reset `clientRef.current = null` after `dispose()` so remounts get a fresh worker.
7. **Mobile header overlap at `390×844` & WCAG AA contrast (caught by live QA audit!)**
   - *Fix:* Hid GPU adapter suffix / secondary labels on `<= 640px` screens so `localscribe` never overlaps `WebGPU`; tightened muted text contrast colors across Light and Dark modes; added honest `~935 MB` warning + `maxLength={12000}` to v1.5 Notes.

---

## 6. Real Measured Benchmarks (Easy Numbers to Remember!)

Measured on **Apple Silicon M5 (16 GB RAM, Chrome WebGPU, `apple • metal-3`)** using one `24-second` English WAV clip (`localscribe-benchmark.wav`):

- **`tiny-en` (`fp16/q4`):** **`618 ms`** (**38.9× real-time**) — fastest, weaker on jargon (`"RetriVall"`).
- **`base-en` (`fp16/q4`, DEFAULT):** **`791 ms`** (**30.4× real-time**), **`165.6 MB`** cache — nailed `WebGPU`, `Retrieval Augmented Generation`, `ONNX`, `TypeScript`.
- **`base-multi` (`fp16/q4`):** **`909 ms`** (**26.4× real-time**), **`~160 MB`** delta — multilingual near-`base-en` speed.
- **`small-en` (`fp16/q4`):** **`1.55 s`** (**15.5× real-time**), **`~393 MB`** delta — clean sentence punctuation & subtitle chunks.
- **`large-v3-turbo` (`fp16/q4`, opt-in):** **`3.43 s`** (**7.0× real-time**), **`~1.45 GB`** delta, **`5 min 9 s`** cold download — best quality (~98% words; *only* model to capitalize `ONNX Runtime`, `Whisper`, keep `WebGPU`, and put the sentence period!).
- **Offline proof (`base-en`, `10 s` live mic, DevTools Offline):** **`1.08 s`** warm load, **`473 ms`** inference (**22.0× real-time**), **`0` uploads**.
- **True Wi-Fi-OFF proof:** Turned macOS Wi-Fi completely off, recorded a fresh `21 s` clip live on `https://localscribe.amankhan34356.workers.dev`, and transcribed cleanly on WebGPU.
- **v1.5 Notes model (`Qwen2.5-0.5B-Instruct`, `q4f16`):** Measured **`934.7 MB`** download size during live QA audit.

---

## 7. Security, Privacy & CI/CD Summary

- **Live HTTP Headers** (verified via `curl -sI`):
  - `Content-Security-Policy` (allows only `'self'`, `'wasm-unsafe-eval'`, Hugging Face origins, pinned `cdn.jsdelivr.net`, `blob:`, `data:`)
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: credentialless`
  - `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`
  - `Referrer-Policy: no-referrer`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
- **No Cloudflare Zero Trust Access wall:** Left public so anyone can open and use it with zero login.
- **4-Job Parallel GitHub Actions CI (`.github/workflows/ci.yml`):**
  1. `Typecheck` (`tsc -b --noEmit`)
  2. `Lint` (`oxlint` — 0 warnings/errors across 31 files)
  3. `Unit Tests` (`vitest run` — **39/39 passing**)
  4. `Build & Cloudflare Guard` (`needs: [typecheck, lint, test]` — builds `dist/`, verifies `dist/_headers` exists, and fails if any file exceeds `25 MiB`).
- **Node version:** Pinned to **Node `22`** in CI and Cloudflare (matches `vitest@5` `engines.node`).

---

## 8. Honest Limitations (Always Say These Confidently!)

Saying real limitations openly makes you sound like a **senior engineer**:
- **First download needed once:** Models aren't magically pre-installed — Whisper `base.en` is `~166 MB`, `large-v3-turbo` is `~1.45 GB`, and optional `Qwen2.5-0.5B` is `~935 MB`.
- **Single-clip synthetic benchmark:** Numbers above are 1 run per model on clean macOS TTS — real noisy rooms, accents, and multi-minute clips haven't been statistically averaged yet.
- **WASM (CPU) fallback not benchmarked yet:** Automatic fallback is implemented and tested via unit tests, but side-by-side M5 CPU vs. GPU numbers are still a future task.
- **Memory guardrails:** Compressed `.mp4` / audio expands heavily into uncompressed PCM RAM (`AudioContext.decodeAudioData()`), so limits are honestly enforced (`100 MB / 30 min` audio, `150 MB / 10 min` video, `15 min` mic).
- **Browser codecs & speaker labels:** Proprietary codecs (e.g., AC-3/DTS) or silent videos won't decode; speaker diarization ("who spoke when") is out of scope.
- **No cloud fallback:** By design — if a device lacks both WebGPU and WebAssembly, the app tells you honestly instead of secretly uploading audio.

---

## 9. Likely Interview Questions & Crisp Answers

**Q: "Why didn't you use FastAPI + Whisper on the backend?"**  
> Two reasons: **privacy** (sensitive audio never leaves the device) and **unit economics** (zero GPU bills — `$0` hosting even if 50,000 people try it tomorrow).

**Q: "What happens if a user's browser doesn't support WebGPU?"**  
> We detect `navigator.gpu.requestAdapter()` and `shader-f16` upfront, fall back automatically to multi-threaded WASM (`q8/q8`), and show which backend actually ran in `Run details`.

**Q: "How do you stop a giant video file from crashing the tab?"**  
> Guardrails run before decoding (type, MIME, size), video duration is probed via `<video preload="metadata">` before `decodeAudioData()`, we decode straight at `16 kHz` mono, and we always close `AudioContext` + revoke Object URLs in `finally`.

**Q: "Wait — you said 'zero network', why did CSP allow `cdn.jsdelivr.net`?"**  
> Only for the static pinned `onnxruntime-web@1.31.1` WASM runtime binary so our Cloudflare bundle stays ~1.5 MB (under Cloudflare's 25 MiB per-file cap). It is cached inside `'transformers-cache'` via `env.useWasmCache = true`, and **zero user audio** ever leaves the browser.

**Q: "How do you know your audio never gets uploaded?"**  
> Strict CSP `connect-src`, zero analytics/SDKs/external fonts, open-source code, and we verified both DevTools `Offline` mode (`0` uploads, `22× real-time`) and true macOS Wi-Fi-OFF live recording & transcription on the deployed URL.

**Q: "What would you build next in v2?"**  
> WASM-vs-WebGPU benchmark rows on real noisy human speech, custom vocabulary prompting (`prompt_ids`) for domain jargon & brand names, streaming chunk-by-chunk transcript preview during long files, and optional speaker diarization.

---

## 10. File Map Cheat Sheet (If Asked "Where Is X?")

- `src/core/models.ts` — All 5 Whisper presets + split dtypes + honest warnings
- `src/core/guardrails.ts` — File type/MIME/size/duration rules
- `src/core/capabilities.ts` — WebGPU / `shader-f16` / WASM / storage probe
- `src/core/exporters.ts` — `.txt`, `.md`, `.srt` (integer-ms safe), `.json` + filename sanitizer
- `src/core/telemetry.ts` — Safe `RTF`, duration, and byte formatters
- `src/core/notes.ts` — Opt-in `Qwen2.5-0.5B-Instruct` prompts & parser
- `src/media/audioDecode.ts` — Safe 16 kHz mono decoder + video metadata probe + cleanup
- `src/media/micRecorder.ts` — `MediaRecorder` wrapper + guaranteed `track.stop()`
- `src/media/wavEncode.ts` — Pure 16-bit PCM WAV encoder
- `src/worker/protocol.ts` — Typed UI <-> Whisper Worker message contract
- `src/worker/whisper.worker.ts` — Whisper WebGPU/WASM worker + Cache API
- `src/worker/client.ts` — RPC wrapper + cloned Transferable + `worker.terminate()` cancel
- `src/worker/notes.worker.ts` & `src/worker/notesClient.ts` — Separate v1.5 notes LLM worker
- `src/components/` — `InputTabs`, `ModelControls`, `AudioPlayerBar`, `TranscriptView`, `NotesPanel`, `TelemetryPanel`, `CapabilityBanner`
- `public/_headers` — Production CSP + COOP/COEP + security headers
- `public/sw.js` — Production-only offline app-shell Service Worker
- `.github/workflows/ci.yml` — 4-job parallel GitHub Actions CI + 25 MiB guard
- `tests/` — 6 Vitest test files (`39` unit tests)

---

## 11. How Browser-Serverless AI Actually Works (Python → Web Translator)

If someone asks *"how does an AI model run with NO server at all?"*, use this simple mental map comparing every new web word to the **Python / ML tools you already know**:

| Web / Browser Term | Python / Backend Equivalent | Plain-English Role in `localscribe` |
| :--- | :--- | :--- |
| **Static hosting (Cloudflare)** | Sending someone a zip of HTML/JS/CSS files | Cloudflare ONLY hands the browser the app's code files — **no Python runs on Cloudflare, no audio goes back to Cloudflare.** |
| **`package.json` / `package-lock.json`** | `pyproject.toml` / `uv.lock` | Lists dependencies and locks exact versions. |
| **TypeScript (`tsc`)** | Python type hints + `mypy` | Catches type mistakes *before* the code runs; disappears after build into plain JS. |
| **Vite** | `uvicorn` + build packager | Runs the local dev server and bundles code into small static files inside `dist/`. |
| **React** | Python functions that return UI | When data changes (like `segments` or `theme`), React updates only that piece of the page. |
| **`oxlint`** | `ruff` | Super-fast linter catching bugs and unused code. |
| **`vitest`** | `pytest` | Runs our 39 unit tests in ~100 ms. |
| **Web Worker** | Celery / multiprocessing worker | Runs heavy AI math in the background so buttons and scrolling never freeze. |
| **`postMessage` + Transferable** | Passing a pointer / IPC queue | Sends the `16 kHz` audio array from UI thread to Worker cleanly. |
| **ONNX Runtime Web** | PyTorch inference engine | Runs exported `.onnx` Whisper & Qwen weights inside the browser. |
| **WebGPU** | `device="cuda"` / `device="mps"` | Lets the browser run matrix math straight on the user's GPU (like Apple M5). |
| **WASM (WebAssembly)** | Compiled C++ CPU fallback (`device="cpu"`) | Runs near-native speed on CPU if WebGPU isn't supported. |
| **`AudioContext` / `OfflineAudioContext`** | `librosa.load(sr=16000)` | Decodes `.mp3`/`.wav`/`.mp4` audio track directly into `16 kHz` mono numbers (`Float32Array`). |
| **`MediaRecorder`** | Local microphone recorder | Captures mic audio in browser memory; `track.stop()` turns off the mic hardware immediately. |
| **Cache API (`transformers-cache`)** | `~/.cache/huggingface/` | Saves downloaded AI weights inside the browser so repeat & offline runs need `0` internet. |
| **Service Worker (`public/sw.js`)** | Local offline copy of the app | Saves the HTML/CSS/JS shell so **even reloading the page works with Wi-Fi off**. |
| **CSP / `COOP` / `COEP`** | Firewall allowlist + multi-thread unlock | CSP blocks unknown network calls; `COOP/COEP` turns on `SharedArrayBuffer` so WASM can use multiple CPU threads. |

### What Actually Happens From Click to Transcript (Zero Server!)
1. You open `https://localscribe.amankhan34356.workers.dev`. Cloudflare sends **~1.5 MB** of static HTML/CSS/JS files. After that, **Cloudflare's job is finished.**
2. Your browser runs `capabilities.ts` to check *"do I have a GPU (WebGPU) and `shader-f16`?"*
3. You pick a file, video, or mic recording. Your browser **turns the sound into a plain list of numbers** (`16,000` numbers per second, mono `Float32Array`).
4. That list of numbers is handed to a background **Web Worker** inside the **same browser tab** (never over the internet!).
5. The first time you pick a model, the Worker downloads the compressed `.onnx` weights from **Hugging Face** (and the runtime `.wasm` file once from **jsDelivr**) and saves them in your browser's **Cache API**.
6. Your laptop's **GPU (or CPU fallback)** multiplies those audio numbers through the Whisper model and returns timestamped text segments.
7. Clicking `.srt` / `.md` / `.txt` / `.json` / `Download WAV` builds a file **right in browser memory** and triggers a local save. **No server ever saw the audio or the text.**

---

## 12. How to Explain "How Did You Build This?" (Honestly & Confidently!)

You do **not** need to pretend you're a 10-year React/CSS expert — in fact, being honest about your strengths makes you look **much more impressive**:

> *"My core background is Python, FastAPI, RAG, LLMOps, and DevSecOps — not TypeScript or frontend. I wanted to build an AI app where privacy is mathematically guaranteed by architecture and server cost is literally $0, so I pushed myself to build **localscribe** directly in the browser using WebGPU.*
>
> *I designed the system the exact way I design ML systems in Python: pure tested core logic first (`models`, `guardrails`, `capabilities`, `exporters`, `RTF telemetry`), strict resource cleanup, background worker isolation, split encoder/decoder quantization, real reproducible benchmarking on my M5, hardened security headers, and automated CI/CD.*
>
> *I used AI-assisted step-by-step guidance to translate those engineering patterns into TypeScript/React/WebGPU syntax — but I verified, tested, benchmarked, debugged, and deployed every layer myself."*

### The 5 Things to Remember Cold (Draw This on a Whiteboard in 60 Seconds!)
1. **3-box diagram:** `Input (Audio/Mic/Video) -> 16 kHz mono on Main Thread -> Dedicated Web Worker (Whisper / optional Qwen2.5) -> WebGPU or WASM -> Browser Cache API`.
2. **Why zero server:** Privacy (audio never leaves RAM) + `$0` forever (Cloudflare only serves ~1.5 MB of static files).
3. **Why two tricks made it production-ready:**
   - **Externalized pinned `onnxruntime-web@1.31.1` WASM** to beat Cloudflare's 25 MiB per-file limit (`28.5 MB -> ~1.5 MB`).
   - **`COOP: same-origin` + `COEP: credentialless`** to enable multi-threaded WASM without breaking Hugging Face fetches.
4. **One real benchmark insight:** Switching `whisper-tiny.en` encoder from `fp32 -> fp16` cut inference by **27%** (`844 ms -> 618 ms`, **38.9× real-time**), while `base.en` (`165.6 MB`, **30.4× real-time**) beat `large-v3-turbo` (`~1.45 GB`, **7.0× real-time**, best accuracy) as the right default.
5. **One honest limitation:** First load still downloads model weights once, and WASM-vs-WebGPU + noisy real-world speech benchmarks are next on the roadmap.

