<div align="center">

# localscribe

**Zero-server, offline WebGPU audio, microphone & video transcription studio.**  
Run quantized Whisper and optional local notes entirely inside your browser — no install, no login, no uploads, **$0 server cost**.

<p>
  <a href="https://localscribe.amankhan34356.workers.dev"><img src="https://img.shields.io/badge/Live_Demo-localscribe.workers.dev-171716?style=for-the-badge" alt="Live Demo" /></a>
  <a href="https://github.com/Amankhan1009/localscribe/actions/workflows/ci.yml"><img src="https://github.com/Amankhan1009/localscribe/actions/workflows/ci.yml/badge.svg?style=for-the-badge" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/Cost-$0_Serverless-1f6b45?style=for-the-badge" alt="$0 Server Cost" />
  <img src="https://img.shields.io/badge/Privacy-Zero_Upload-2b5b84?style=for-the-badge" alt="Zero Upload" />
</p>

<p>
  <a href="https://localscribe.amankhan34356.workers.dev">Open Live App</a>
  &nbsp;·&nbsp;
  <a href="#benchmarks">Benchmarks</a>
  &nbsp;·&nbsp;
  <a href="#architecture">Architecture</a>
  &nbsp;·&nbsp;
  <a href="#verify-zero-upload-yourself">Privacy Proof</a>
  &nbsp;·&nbsp;
  <a href="./docs/README.md">Documentation</a>
</p>

</div>

<br />

<table>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/assets/localscribe-light.png" alt="localscribe studio in Light mode" />
      <br /><sub><b>Light mode</b> — warm paper daylight studio</sub>
    </td>
    <td align="center" width="50%">
      <img src="./docs/assets/localscribe-dark.png" alt="localscribe studio in Dark mode" />
      <br /><sub><b>Dark mode</b> — neutral charcoal studio</sub>
    </td>
  </tr>
</table>

---

## Why `localscribe` Exists

Sensitive recordings should not have to travel to a third-party cloud just to become text.

`localscribe` downloads a quantized Whisper model **once** into your browser's Cache API, then processes everything locally on your GPU (with automatic WASM/CPU fallback). Even with Wi-Fi turned off, you can record, transcribe, scrub audio, generate notes, and export transcripts.

Built for:
- **Journalists & researchers** transcribing confidential interviews offline.
- **Students** turning lectures and voice memos into searchable notes with no usage caps.
- **Doctors, lawyers, therapists & HR teams** handling private recordings on-device.
- **Creators & developers** generating clean `.srt` subtitles with zero logins or watermarks.

---

## Key Capabilities

| Area | What It Does |
| :--- | :--- |
| **Capability Check** | Probes WebGPU, `shader-f16`, multi-threaded WASM (`SharedArrayBuffer`), and storage quota; recommends a safe default automatically. |
| **3 Local Input Modes** | **Audio** (`.wav`, `.mp3`, `.m4a`, `.webm` · max `100 MB` / `30 min`), **Live Mic** (`MediaRecorder` with pause/resume, 15-min cap, guaranteed `track.stop()`), and **Short Video** (`.mp4`, `.mov`, `.webm` · max `150 MB` / `10 min`, audio track extracted locally). |
| **On-Device Whisper** | Runs quantized `onnx-community/whisper-*` models in a dedicated Web Worker (`WebGPU` primary, automatic `WASM/CPU` fallback) with byte-weighted multi-file progress, instant `Cancel` (`worker.terminate()`), and one-click **Clear cache**. |
| **Playback & Seeking** | Built-in audio player with clickable transcript timestamps; encodes mic recordings and video audio to universal 16-bit PCM `.wav` for smooth scrubbing and offline download. |
| **Search & Exports** | Live keyword filtering, copy-to-clipboard, and client-side `.txt`, `.md`, `.srt` (integer-ms safe rounding), and `.json` exports. |
| **Optional Notes (v1.5)** | Strictly opt-in `Qwen2.5-0.5B-Instruct` (`q4f16`/`q4`) in a separate Web Worker that produces grounded Markdown (`Summary`, `Key Points`, `Action Items`) from a transcript or pasted private text, with a `Release LLM memory` button. |
| **Offline Shell & Themes** | Production Service Worker (`/sw.js`) caches the app shell for offline reloads without touching model caches; CSP-safe Light/Dark theme toggle persisted in `localStorage`. |
| **Telemetry** | Real-time `Run details` showing input source, backend, model/dtype, load time, inference time, **Real-Time Factor (`RTF`)**, and total browser cache size. |

---

## Architecture

```text
  Audio File / Live Mic / Short Video
                  │
                  ▼
     Main UI Thread (src/media/)
     ├─ Pre-decode guardrails (type, size, duration)
     ├─ Direct 16 kHz mono decode (AudioContext + OfflineAudioContext)
     ├─ Universal 16-bit WAV encoding for mic / video playback & download
     └─ Guaranteed cleanup (AudioContext.close, track.stop, URL.revokeObjectURL)
                  │
       postMessage (Transferable ArrayBuffer)
                  │
        ┌─────────┴──────────┐
        ▼                    ▼
  Whisper Web Worker    Notes Web Worker (opt-in v1.5)
  @huggingface/         @huggingface/
  transformers          transformers
  ├─ WebGPU (primary)   ├─ Qwen2.5-0.5B-Instruct
  ├─ WASM fallback      ├─ WebGPU (q4f16) / WASM (q4)
  └─ Cache API          └─ Independent VRAM release
```

The main UI thread never runs model loading or inference, keeping buttons, search, playback, and cancellation responsive throughout.

---

## Benchmarks

Measured directly on the live deployment (`https://localscribe.amankhan34356.workers.dev`) using Chrome on **Apple Silicon M5 (16 GB RAM, `apple • metal-3`, `shader-f16: Yes`)** and the standardized fixture `localscribe-benchmark.wav` (`00:24`, `16 kHz` mono).  
Full methodology, ground-truth text, and caveats live in [`docs/BENCHMARKS.md`](./docs/BENCHMARKS.md).

| Model Preset | Dtype (`enc / dec`) | Cold Load | Inference | RTF (Speed) | Est. Size Delta | Best For |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`tiny-en`** | `fp16 / q4` | `61.39 s`* | **`618 ms`** | **`0.03x` (38.9×)** | — | Maximum speed & low-spec fallback |
| **`base-en`** *(default)* | `fp16 / q4` | `17.24 s`** | **`791 ms`** | **`0.03x` (30.4×)** | **`165.6 MB`** | Best everyday balance (`WebGPU`, `RAG`, `ONNX`, `TypeScript` exact) |
| **`base-multi`** | `fp16 / q4` | `19.69 s` | `909 ms` | `0.04x` (26.4×) | `~159.9 MB` | Multilingual clips at near-`base-en` speed |
| **`small-en`** | `fp16 / q4` | `41.75 s` | `1.55 s` | `0.06x` (15.5×) | `~393.4 MB` | Better sentence boundaries & subtitle chunks |
| **`large-v3-turbo`** | `fp16 / q4` | `309.22 s` | `3.43 s` | `0.14x` (7.0×) | `~1.45 GB` | Highest accuracy & casing (~98% words; opt-in desktop GPU) |

*\*Network variance during fetch; cumulative cache held prior `fp32` + new `fp16` files.  
\*\*Cold load from earlier live mic test (`411 ms` warm on `localscribe-benchmark.wav`). Earlier DevTools `Offline` mic test (`00:10`): **`1.08 s`** warm load, **`473 ms`** inference, **`0.05x` (22.0× real-time)**, `0` uploads.*

---

## Verify Zero-Upload Yourself

1. Open [localscribe.amankhan34356.workers.dev](https://localscribe.amankhan34356.workers.dev) and transcribe once so the model caches locally.
2. Open **DevTools → Network** (keep the filter box empty) and click **Clear**.
3. **Turn off Wi-Fi** (or enable Airplane Mode).
4. Record a mic clip, click **Re-run**, export `.srt` / `.md` / `.txt` / `.json`, or even reload the tab — confirm **0 outgoing upload requests**.

### Verified Production Security Headers

Live response headers confirmed via `curl -sI https://localscribe.amankhan34356.workers.dev`:
- `Content-Security-Policy` locked strictly to `'self'`, `'wasm-unsafe-eval'`, Hugging Face Hub (`huggingface.co`, `*.huggingface.co`, `*.hf.co`), and pinned `https://cdn.jsdelivr.net` (`onnxruntime-web@1.31.1`)
- `Cross-Origin-Opener-Policy: same-origin` & `Cross-Origin-Embedder-Policy: credentialless` (enables `SharedArrayBuffer` for multi-threaded WASM fallback)
- `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`
- `Referrer-Policy: no-referrer` · `X-Content-Type-Options: nosniff` · `X-Frame-Options: DENY`

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Frontend & Build | **React 19**, **TypeScript 7**, **Vite 8**, custom CSS design tokens |
| Browser ML Runtime | **`@huggingface/transformers` v4** + pinned `onnxruntime-web@1.31.1` (`useWasmCache`) |
| Media Pipeline | Web Audio API (`AudioContext`, `OfflineAudioContext`), `MediaRecorder`, custom 16-bit WAV encoder |
| Quality & CI | **Vitest** (`39` unit tests), **`oxlint`**, strict `tsc -b --noEmit`, 4-job **GitHub Actions CI** |
| Hosting (`$0`) | **Cloudflare Workers Static Assets** (unlimited static requests, global HTTPS edge) |

---

## Local Development

```bash
git clone https://github.com/Amankhan1009/localscribe.git
cd localscribe
npm install

npm run dev         # Local dev server with COOP/COEP headers
npm run typecheck   # tsc -b --noEmit
npm run lint        # oxlint
npm test            # vitest run (39 unit tests)
npm run build       # tsc -b && vite build (~1.5 MB dist/)
```

> **Security note on `npm warn allow-scripts`:** npm 11 blocks post-install scripts by default. `localscribe` never uses Node native binaries (`onnxruntime-node`), so keeping post-install scripts unapproved reduces the supply-chain attack surface.

---

## Project Status

Live phase tracking, commit history, and milestones are maintained in [`docs/MILESTONES.md`](./docs/MILESTONES.md) and [`docs/DEVELOPMENT_LOG.md`](./docs/DEVELOPMENT_LOG.md).

---

## Documentation ([`docs/`](./docs/README.md))

| Document | Contents |
| :--- | :--- |
| [`docs/README.md`](./docs/README.md) | Documentation index & quick navigation |
| [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md) | Data flow, module boundaries, model presets, and design decisions |
| [`docs/PRIVACY_MODEL.md`](./docs/PRIVACY_MODEL.md) | Zero-upload guarantees, threat model, and CSP/header controls |
| [`docs/BENCHMARKS.md`](./docs/BENCHMARKS.md) | Full 5-model M5 WebGPU leaderboard, methodology, and honest gaps |
| [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) | Live Cloudflare configuration, `$0` hosting notes, and verified headers |
| [`docs/LIMITATIONS.md`](./docs/LIMITATIONS.md) | Input size/duration guardrails, codec limits, and browser caveats |
| [`docs/DEVELOPMENT_LOG.md`](./docs/DEVELOPMENT_LOG.md) | Chronological step-by-step build log mapped to Git commits |
| [`docs/MILESTONES.md`](./docs/MILESTONES.md) | Phase checklist and completion criteria |
| [`docs/ROADMAP.md`](./docs/ROADMAP.md) | Prioritized quick wins and optional v2 ideas |

---

## License

Released under the [MIT License](./LICENSE).
