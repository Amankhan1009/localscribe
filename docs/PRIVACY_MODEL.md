# Privacy & Security Model — `localscribe`

## 1. Core Privacy Promise

- **Zero audio/video uploads:** All file reading, video audio-track extraction, microphone recording, resampling, Whisper inference, and transcript exports execute strictly inside the user's browser tab.
- **Zero backend / zero database / zero accounts:** There is no server to receive or log user recordings.
- **Zero analytics, zero trackers, zero external fonts:** `index.html` loads no third-party stylesheets, fonts, or telemetry scripts.

---

## 2. Expected Network Activity

The **only** intended outbound network traffic is:
1. The **one-time download** of quantized Whisper model weights and tokenizer/config files from Hugging Face Hub when a model is not yet in the browser's Cache API.
2. The **one-time download** of the pinned `onnxruntime-web@1.31.1` WASM runtime binary/factory from `cdn.jsdelivr.net` (cached automatically in `'transformers-cache'` via `env.useWasmCache = true`), used so `dist/` stays well below Cloudflare Pages' 25 MiB per-file limit.

| Event | Network Requests Expected | Audio Data Sent? |
| :--- | :--- | :--- |
| First load of a model preset (cache miss) | `GET` requests to Hugging Face model origins for ONNX weights & JSON configs | **No** |
| Repeat load of cached model (cache hit / Wi-Fi off) | `0` external requests | **No** |
| Selecting audio/video file, recording mic, transcribing, exporting | `0` external requests | **No** |

*(Verified once in Chrome DevTools `Offline` mode on M5 WebGPU: `1.08 s` warm load, `473 ms` inference, `0` uploads. Final unfiltered Network-tab + Airplane Mode screenshot capture scheduled before Phase 10 launch.)*

---

## 3. Security Controls (Implemented vs. Planned)

### Implemented
- [x] Zero external links/fonts/scripts in `index.html`.
- [x] Cross-origin isolation headers configured in `vite.config.ts` (`COOP: same-origin`, `COEP: credentialless`).
- [x] Supply-chain minimization: `onnxruntime-node` / native post-install scripts left unapproved under npm 11 `allow-scripts`.
- [x] Input guardrails (`src/core/guardrails.ts`) validate extension, MIME type, file size, non-empty size, and finite duration before decoding.
- [x] Export filename sanitization (`src/core/exporters.ts`) strips path separators and unsafe characters before generating download filenames.
- [x] Strict TypeScript mode (`noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`, `verbatimModuleSyntax`) + `oxlint`.

### Planned (Phases 4–9)
- [x] Pre-decode video duration probe + `URL.revokeObjectURL()` + guaranteed `AudioContext.close()` cleanup (`src/media/audioDecode.ts`, `d413a9b`).
- [x] Strict **Content Security Policy (CSP)** + security headers in `public/_headers` (`362efb0`), updated with pinned `https://cdn.jsdelivr.net` origin for `onnxruntime-web@1.31.1` WASM runtime (Step 17).
- [x] Security headers in `public/_headers` (`362efb0`), **verified live on production** (`https://localscribe.amankhan34356.workers.dev` via `curl -sI`): `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY`, `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`, `COOP: same-origin`, `COEP: credentialless`, and strict `CSP`.
- [x] Guaranteed microphone track cleanup (`track.stop()`) in every exit path (`stop`, `cancel`, `onerror`, constructor failure) via `src/media/micRecorder.ts` (`c83322a`).
- [x] Worker-side cache inspection & clear handler (`clear-cache` disposes pipeline and deletes `'transformers-cache'` in `src/worker/whisper.worker.ts`, `ab4c133`); UI button wired in Phase 6.
- [ ] Optional PWA / Service Worker offline app-shell caching (Phase 7).

---

## 4. Threat Model Summary

| Risk | Mitigation | Status |
| :--- | :--- | :--- |
| Accidental audio upload via analytics/API | No backend, no SDKs, strict CSP `connect-src` | Partially done (CSP in Phase 7) |
| Malicious or oversized file crashing tab | Pre-decode extension, MIME, size, and duration guardrails | Core logic done (`fab5167`); UI wiring Phase 4 |
| Microphone left recording after stop/error | Guaranteed `stream.getTracks().forEach(t => t.stop())` in every exit path | Done (`c83322a`) |
| Browser fingerprinting via `adapter.info` | Only displayed locally in UI; never transmitted | Done (`7a5791e`) |
| Cross-site scripting via transcript text | React escapes rendered text by default; exports written as plain Blobs | Planned Phase 6 |
| Third-party npm post-install compromise | Unused post-install scripts kept unapproved under npm 11 | Done |
| Persistent local cache on shared computer | Worker `clear-cache` handler done (`ab4c133`); UI button in Phase 6 | Partially done |

---

## 5. How Users Will Independently Verify Zero Upload (Phase 7 Procedure)

1. Open `localscribe` and select a model once to populate Browser Cache.
2. Open **DevTools -> Network** tab and click **Clear**.
3. Optionally **turn off Wi-Fi / enable Airplane Mode**.
4. Upload an audio/video file or record via microphone and run transcription.
5. Export `.txt`, `.md`, `.srt`, and `.json`.
6. Confirm **zero** outgoing upload requests appear in the Network tab.
