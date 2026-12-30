# Architecture — `localscribe`

`localscribe` is a **100% client-side, zero-server** web application. There is no backend API, no database, no login, and no cloud inference fallback.

---

## 1. High-Level Data Flow

```text
+-------------------------------------------------------------------+
|                        USER'S DEVICE ONLY                         |
|                                                                   |
|  [Input Modes]                                                    |
|   - Audio file (.wav / .mp3 / .m4a / .webm)                       |
|   - Live mic (MediaRecorder -> Blob)                              |
|   - Short video (.mp4 / .mov / .webm -> audio track only)         |
|                          |                                        |
|                          v                                        |
|  [Main UI Thread: src/media/]                                     |
|   - Pre-decode guardrails (src/core/guardrails.ts)                |
|   - Web Audio API decode -> mono mix -> resample to 16 kHz        |
|   - Output: Float32Array (raw 1D PCM, exact Whisper input)        |
|   - Guaranteed cleanup: AudioContext.close(), track.stop(),       |
|     URL.revokeObjectURL()                                         |
|                          |                                        |
|      postMessage (Transferable ArrayBuffer — zero-copy)           |
|                          v                                        |
|  [Dedicated Web Worker: src/worker/]                              |
|   - @huggingface/transformers (ONNX Runtime Web)                  |
|   - Browser Cache API (offline persistence + clear-cache control) |
|   - Backend: WebGPU (primary) -> WASM/CPU (automatic fallback)    |
|   - Chunked Whisper inference + timestamps + cancel support       |
|                          |                                        |
|      postMessage (progress, segments, RTF telemetry, errors)      |
|                          v                                        |
|  [Main UI Thread: src/components/]                                |
|   - Capability banner & model selector                            |
|   - Searchable timestamped transcript                             |
|   - Client-side Blob downloads: .txt / .md / .srt / .json         |
|   - Live telemetry panel (backend, load time, inference, RTF)     |
+-------------------------------------------------------------------+
```

---

## 2. Folder Layout & Module Boundaries

| Path | Status | Responsibility |
| :--- | :--- | :--- |
| `src/core/models.ts` | Done (`fab5167`) | Verified `onnx-community/whisper-*` preset registry and split encoder/decoder dtype resolver (`webgpu` vs `wasm`) |
| `src/core/guardrails.ts` | Done (`fab5167`) | Pure validation for file extension, MIME type, size limits, and duration limits (including `NaN`/`Infinity` checks) |
| `src/core/capabilities.ts` | Done (`7a5791e`) | Dependency-injected capability report builder + browser probe for WebGPU, `shader-f16`, WASM, cross-origin isolation, and storage quota |
| `src/core/exporters.ts` | Done (`d879feb`) | Timestamp formatters (`MM:SS`, SRT `HH:MM:SS,mmm` integer-ms rounding), `.txt`/`.md`/`.srt`/`.json` exporters, filename sanitizer |
| `src/core/telemetry.ts` | Done (`d879feb`) | Safe `RTF` (`inferenceMs / 1000 / audioDurationSeconds`) math and byte/duration/speed formatters |
| `src/media/audioDecode.ts` | Done (`d413a9b`) | Safe pre-decode guardrails, best-effort `<video preload="metadata">` duration probe with URL cleanup, `AudioContext.close()` in `finally`, and `OfflineAudioContext` resampling to 16 kHz mono `Float32Array` |
| `src/media/micRecorder.ts` | Done (`c83322a`) | `MediaRecorder` wrapper with cross-browser MIME negotiation, pause/resume-accurate timer, 15-min auto-stop, permission error mapping, and guaranteed `track.stop()` cleanup |
| `src/media/wavEncode.ts` | Done (pending push) | Pure 16-bit PCM WAV encoder for universal playback/seeking and downloading mic recordings & video-extracted audio (`tests/wavEncode.test.ts`) |
| `src/worker/protocol.ts` | Done (`ab4c133`) | Discriminated union request/response message protocol between UI thread and Whisper worker |
| `src/worker/whisper.worker.ts` | Done (`ab4c133`) | Dedicated ES module worker running `@huggingface/transformers` Whisper (`WebGPU` -> `WASM` fallback, `shader-f16` guard, progress streaming, chunked timestamps, `.dispose()`, Cache API size/clear) |
| `src/core/notes.ts` | Done (v1.5) | Pure `Qwen2.5-0.5B-Instruct` prompt builder, `q4f16`/`q4` selector, `12,000`-char input truncation, and output extractor (`tests/notes.test.ts`) |
| `src/worker/notes.worker.ts` & `src/worker/notesClient.ts` | Done (v1.5) | Separate opt-in Web Worker + RPC client for local LLM notes/action items (isolated from Whisper worker, instant cancel, `releaseMemory()`) |
| `src/components/NotesPanel.tsx` | Done (v1.5) | Collapsible opt-in notes & action-items UI (current transcript or pasted text, Copy/Export `.md`, smooth progress) |
| `public/sw.js` | Done (v1.5) | Production-only offline app-shell Service Worker (network-first HTML, cache-first same-origin `/assets/`; ignores cross-origin HF/jsDelivr) |
| `src/worker/client.ts` | Done (`aa10c4e`) | Main-thread RPC-style client managing lazy worker creation, `requestId` correlation, cloned transferable `ArrayBuffer` sends, crash handling, and instant `worker.terminate()` cancel |
| `src/components/` | Done (`2b145d0`, `45729bf`) | `CapabilityBanner.tsx`, `ModelControls.tsx`, `TelemetryPanel.tsx`, `InputTabs.tsx`, `TranscriptView.tsx` |
| `src/App.tsx` | Done (`45729bf`) | Connects capability probe, model/cache controls, 3 input modes, `WhisperWorkerClient` (StrictMode-safe ref), transcript search/export, and telemetry panel |
| `tests/` | Partial (Phase 3 done) | Vitest unit tests (`guardrails`, `capabilities`, `exporters`, `telemetry`) |
| `docs/` | Maintained | Architecture, privacy model, benchmarks, dev log, milestones, deployment plan, limitations |
| `public/_headers` | Pending (Phase 7/9) | Cloudflare Pages security headers (CSP, COOP, COEP, Referrer-Policy, Permissions-Policy) |
| `.github/workflows/ci.yml` | Done (`19052e1`, `3d2a1d7`) | 4-job GitHub Actions CI: parallel `Typecheck`, `Lint`, `Unit Tests` -> `Build & Cloudflare Guard` (`dist/_headers` + 25 MiB limit check) |

---

## 3. Key Architectural Decisions

1. **Pure logic isolated in `src/core/`:** Zero React or DOM coupling enables fast Node-based Vitest tests (currently 30 tests in ~100 ms).
2. **Split encoder/decoder quantization (`models.ts`):** Whisper's `encoder_model` stays higher precision (`fp16`/`fp32` on WebGPU, `q8` on WASM) to protect acoustic accuracy, while `decoder_model_merged` uses `q4` on WebGPU / `q8` on WASM to shrink footprint.
3. **`shader-f16` detection (`capabilities.ts`):** Devices with WebGPU but without `shader-f16` are flagged early so the worker can safely fall back from `fp16` to `fp32`.
4. **Cross-origin isolation (`vite.config.ts`):** Dev and preview servers emit:
   - `Cross-Origin-Opener-Policy: same-origin`
   - `Cross-Origin-Embedder-Policy: credentialless`  
   This enables `SharedArrayBuffer` for multi-threaded WASM fallback without breaking cross-origin Hugging Face weight downloads that may omit explicit CORP headers.
5. **ES module Web Worker (`worker: { format: 'es' }`):** Configured in Vite 8 so dynamic imports and modern module semantics inside `@huggingface/transformers` build cleanly.
6. **Strict TypeScript 7 rules:** `erasableSyntaxOnly: true` (string literal unions instead of `enum`), `verbatimModuleSyntax: true` (explicit `import type`), `noUnusedLocals`, and `noUnusedParameters`.
7. **Minimal custom CSS:** Chosen over Tailwind CSS to minimize dependencies and bundle weight.
8. **Linter (`oxlint`):** Uses the fast Rust-based linter scaffolded by `create-vite v9.4.2` (`0` warnings/errors across `12` files).

---

## 4. Verified Model Presets (`src/core/models.ts`)

| Preset ID | Label | Hugging Face Repo | Approx. Scale | WebGPU Dtypes | WASM Dtypes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `tiny-en` | Tiny (English) | `onnx-community/whisper-tiny.en` | ~39M params | `enc: fp16`, `dec: q4` *(auto `fp32` if no `shader-f16`)* | `enc: q8`, `dec: q8` |
| `base-en` *(default)* | Base (English) | `onnx-community/whisper-base.en` | ~74M params | `enc: fp16`, `dec: q4` | `enc: q8`, `dec: q8` |
| `base-multi` | Base (Multilingual) | `onnx-community/whisper-base` | ~74M params | `enc: fp16`, `dec: q4` | `enc: q8`, `dec: q8` |
| `small-en` | Small (English) | `onnx-community/whisper-small.en` | ~244M params | `enc: fp16`, `dec: q4` | `enc: q8`, `dec: q8` |
| `large-v3-turbo` *(opt-in)* | Large v3 Turbo (Multilingual) | `onnx-community/whisper-large-v3-turbo` | ~809M params | `enc: fp16`, `dec: q4` | `enc: q8`, `dec: q8` |

*Exact download and browser-cache MB sizes are intentionally omitted until measured live in Phase 8.*
