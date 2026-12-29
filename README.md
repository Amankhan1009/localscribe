# localscribe

**Zero-Server, Offline WebGPU Audio, Microphone & Video Transcription Studio**

> Open one link -> zero install -> zero login -> zero upload -> works offline -> free forever.  
> Private audio and video never leave your device. Download the quantized Whisper model once, disconnect Wi-Fi, and transcribe + export right inside your browser for $0 server cost.

![Status](https://img.shields.io/badge/status-in%20development%20(Phase%203%20done)-blue)

---

## Current Status

- [x] **Phase 1** — Architecture, threat model & design approval
- [x] **Phase 2** — Vite + React + TypeScript scaffold, COOP/COEP headers, GitHub repo
- [x] **Phase 3** — Pure core logic (`models`, `guardrails`, `capabilities`, `exporters`, `telemetry`) + 30 passing Vitest unit tests
- [ ] **Phase 4** — Audio, live mic (`MediaRecorder`), and short video-audio ingestion (`16 kHz` mono)
- [ ] **Phase 5** — Dedicated Web Worker + `@huggingface/transformers` Whisper engine (WebGPU / WASM fallback)
- [ ] **Phase 6** — Production UI & LLMOps telemetry panel
- [ ] **Phase 7** — Privacy hardening (strict CSP, offline PWA shell, Network-tab & airplane-mode proof)
- [ ] **Phase 8** — Reproducible M5 WebGPU vs. WASM benchmarks
- [ ] **Phase 9** — GitHub Actions CI & $0 Cloudflare Pages deployment
- [ ] **Phase 10** — Final launch docs, screenshots & verification

> **Note:** No live URL, screenshots, or benchmark numbers are published yet—those slots will be filled with real measured results as Phases 8–10 complete.

---

## Planned v1 Features

1. **Device Capability Checker** — Probes WebGPU (`shader-f16` support), WASM fallback, cross-origin isolation (`SharedArrayBuffer`), and storage quota; recommends a safe preset.
2. **3 Local Input Modes (Zero Upload)** — Audio file (`.wav`, `.mp3`, `.m4a`, `.webm`), live microphone (`MediaRecorder` with guaranteed `track.stop()`), and short video (`.mp4`, `.mov`, `.webm` — audio track extracted locally with guardrails).
3. **On-Device Whisper (Web Worker)** — Quantized `onnx-community/whisper-*` models via `@huggingface/transformers` (`WebGPU` primary, `WASM` fallback), download progress, Cache API persistence, **Clear Cached Models** button, and abort support.
4. **Structured Transcript & Exports** — Searchable timestamped segments with one-click `.txt`, `.md`, `.srt`, and `.json` exports.
5. **Privacy & LLMOps Telemetry Panel** — Real-Time Factor (`RTF = inference time / audio duration`), model load time, backend used, and documented offline verification proof.

---

## Verified Tech Stack

| Layer | Package / Tool | Version (from `package.json`) |
| :--- | :--- | :--- |
| Build / Dev Server | `vite` | `^8.4.5` |
| UI | `react` / `react-dom` | `^19.3.1` |
| Language | `typescript` | `~7.1.2` |
| ML Engine | `@huggingface/transformers` | `^4.4.0` |
| WebGPU Types | `@webgpu/types` | `^0.1.74` |
| Linter | `oxlint` | `^1.98.0` |
| Unit Tests | `vitest` | `^5.1.2` |
| Hosting (planned) | Cloudflare Pages (`$0` static) | Pending Phase 9 |

---

## Local Development

```bash
npm install
npm run typecheck   # tsc -b --noEmit
npm run lint        # oxlint
npm test            # vitest run
npm run build       # tsc -b && vite build
npm run dev         # local dev server with COOP/COEP headers
```

*(Note on `npm warn allow-scripts`: npm 11 blocks post-install scripts by default. `onnxruntime-node` only downloads server/Node native binaries, which `localscribe` never uses—leaving those scripts unapproved keeps the supply-chain footprint smaller.)*

---

## Project Documentation (`docs/`)

- [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) — End-to-end data flow, module boundaries, and WebGPU/WASM design
- [`docs/PRIVACY_MODEL.md`](./docs/PRIVACY_MODEL.md) — Zero-upload guarantees, CSP/COOP/COEP design, and threat model
- [`docs/BENCHMARKS.md`](./docs/BENCHMARKS.md) — Methodology and placeholder table for real M5 runs (Phase 8)
- [`docs/DEVELOPMENT_LOG.md`](./docs/DEVELOPMENT_LOG.md) — Chronological engineering log mapped to Git commits
- [`docs/MILESTONES.md`](./docs/MILESTONES.md) — Phase-by-phase checklist and completion criteria
- [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) — Cloudflare Pages `$0` deployment & header plan
- [`docs/LIMITATIONS.md`](./docs/LIMITATIONS.md) — Honest memory, codec, browser, and model constraints

---

## Live Demo & Screenshots

- **Live URL:** _Pending Phase 9 (Cloudflare Pages deployment)_
- **Screenshots:** _Pending Phase 6–10_
