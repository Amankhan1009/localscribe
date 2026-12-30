# localscribe

**Zero-Server, Offline WebGPU Audio, Microphone & Video Transcription Studio**

> **Open one link -> zero install -> zero login -> zero upload -> works offline -> free forever.**  
> Private audio and video never leave your device. Download a quantized Whisper model once, turn off Wi-Fi, and transcribe + play back + export right inside your browser for **$0 server cost**.

**Live Demo:** https://localscribe.amankhan34356.workers.dev

---

## Project Status

Track live phase progress, verified commits, and architecture decisions in [`docs/MILESTONES.md`](./docs/MILESTONES.md) and [`docs/DEVELOPMENT_LOG.md`](./docs/DEVELOPMENT_LOG.md).

---

## Features

- **Device Capability Probe** — Detects WebGPU, `shader-f16`, multi-threaded WASM (`SharedArrayBuffer`), and available storage quota; recommends a safe model/backend automatically.
- **3 Local Input Modes (Zero Upload)**
  - **Audio files:** `.wav`, `.mp3`, `.m4a`, `.webm` (up to `100 MB` / `30 min`)
  - **Live microphone:** Browser `MediaRecorder` with pause/resume timer, 15-min cap, permission error guidance, and guaranteed `track.stop()` cleanup
  - **Short video:** `.mp4`, `.mov`, `.webm` (up to `150 MB` / `10 min`) — extracts only the audio track locally
- **On-Device Whisper Engine (Web Worker)** — Runs quantized `onnx-community/whisper-*` models via `@huggingface/transformers` + ONNX Runtime Web off the main UI thread (`WebGPU` primary, automatic `WASM/CPU` fallback), with byte-weighted multi-file progress bar, persistent Browser Cache API storage, instant `Cancel` (`worker.terminate()`), and **Clear cache**.
- **In-Page Audio Playback & Export** — Scrub/listen locally, click any transcript timestamp to jump straight to that moment, and download universal 16-bit PCM `.wav` for mic recordings and video-extracted audio.
- **Searchable Transcript & Exports** — Live keyword filter, Copy text, and one-click `.txt`, `.md`, `.srt` (integer-ms safe rounding), and `.json` downloads.
- **Built-in Run Details & Privacy Controls** — Real-Time Factor (`RTF`), load time, inference time, backend/dtype used, strict **CSP** + **COOP/COEP (`credentialless`)** headers, Light/Dark theme toggle, zero analytics, and zero external fonts.
- **Optional On-Device Notes & Action Items (v1.5)** — Strictly opt-in `onnx-community/Qwen2.5-0.5B-Instruct` (`q4f16`/`q4`) running inside a separate dedicated Web Worker to summarize transcripts or pasted private text into Markdown (`Summary`, `Key Points`, `Action Items`) with zero uploads and a one-click **Release LLM memory** button.
- **Offline App-Shell Service Worker (v1.5)** — Production-only `/sw.js` caches the app shell so `localscribe` reloads even while offline without interfering with model caches.

---

## Verified Benchmarks (Apple Silicon M5 · WebGPU)

Measured live at `https://localscribe.amankhan34356.workers.dev` (Chrome, `apple • metal-3`, `shader-f16: Yes`) using standardized `localscribe-benchmark.wav` (`00:24`, `16 kHz` mono). Full methodology and caveats in [`docs/BENCHMARKS.md`](./docs/BENCHMARKS.md).

| Preset | Dtype (`enc / dec`) | Inference | RTF (Speed) | Est. Size Delta | Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`tiny-en`** | `fp16 / q4` | **`618 ms`** | **`0.03x (38.9x)`** | — | Fastest option; weaker on technical terms & punctuation |
| **`base-en`** *(default)* | `fp16 / q4` | **`791 ms`** | **`0.03x (30.4x)`** | **`165.6 MB`** | Best everyday balance (`WebGPU`, `RAG`, `ONNX`, `TypeScript` exact) |
| **`base-multi`** | `fp16 / q4` | `909 ms` | `0.04x (26.4x)` | `~159.9 MB` | Multilingual with near-`base-en` speed |
| **`small-en`** | `fp16 / q4` | `1.55 s` | `0.06x (15.5x)` | `~393.4 MB` | Clean sentence boundaries & subtitle-friendly segments |
| **`large-v3-turbo`** | `fp16 / q4` | `3.43 s` | `0.14x (7.0x)` | `~1.45 GB` | Highest accuracy & casing (~98% words); `~5 min` cold download |

*(Note: `base-en` offline DevTools run on a `00:10` live mic clip measured `1.08 s` warm load, `473 ms` inference, and `0.05x (22.0x real-time)` with `0` uploads.)*

---

## Verify Zero-Upload / Offline Mode Yourself

1. Open https://localscribe.amankhan34356.workers.dev and run one clip so the model downloads into Browser Cache.
2. Open **DevTools -> Network** (leave the filter box empty) and click **Clear**.
3. Turn **Wi-Fi OFF** on your device (keep the tab open).
4. Record a new mic clip or click **Re-run** — confirm **0 outgoing requests** and full local transcription + export.

---

## Tech Stack

| Layer | Package / Tool | Version (from `package.json`) |
| :--- | :--- | :--- |
| Build / Dev Server | `vite` | `^8.4.5` |
| UI | `react` / `react-dom` | `^19.3.1` |
| Language | `typescript` | `~7.1.2` |
| ML Engine | `@huggingface/transformers` | `^4.4.0` *(pinned `onnxruntime-web@1.31.1`)* |
| WebGPU Types | `@webgpu/types` | `^0.1.74` |
| Linter | `oxlint` | `^1.98.0` |
| Unit Tests | `vitest` | `^5.1.2` |
| Hosting (`$0`) | Cloudflare Workers Static Assets | Live |

---

## Local Development

```bash
npm install
npm run typecheck   # tsc -b --noEmit
npm run lint        # oxlint
npm test            # vitest run (39 tests)
npm run build       # tsc -b && vite build (~1.5 MB dist/)
npm run dev         # local dev server with COOP/COEP headers
```

*(CI runs 4 parallel checks on every push: `Typecheck`, `Lint`, `Unit Tests`, and `Build & Cloudflare Guard`.)*

---

## Project Documentation ([`docs/`](./docs/README.md))

- [`docs/README.md`](./docs/README.md) — Documentation index and navigation guide
- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — End-to-end data flow, module boundaries, and WebGPU/WASM design
- [`docs/PRIVACY_MODEL.md`](./docs/PRIVACY_MODEL.md) — Zero-upload guarantees, CSP/COOP/COEP headers, and threat model
- [`docs/BENCHMARKS.md`](./docs/BENCHMARKS.md) — Full verified M5 WebGPU leaderboard & methodology
- [`docs/DEVELOPMENT_LOG.md`](./docs/DEVELOPMENT_LOG.md) — Chronological engineering log mapped to Git commits
- [`docs/MILESTONES.md`](./docs/MILESTONES.md) — Phase-by-phase checklist and completion criteria
- [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) — Live Cloudflare deployment & verified HTTP security headers
- [`docs/LIMITATIONS.md`](./docs/LIMITATIONS.md) — Honest memory, codec, browser, and model constraints
