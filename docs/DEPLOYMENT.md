# Deployment — `localscribe` (`$0` Static Hosting)

> **Status:** **LIVE** at https://localscribe.amankhan34356.workers.dev (Cloudflare Workers Static Assets — `$0`, unlimited static requests).

---

## Hosting Choice: Cloudflare Pages (Free Tier)

| Criterion | Cloudflare Pages (Free) | Vercel (Hobby / Free) |
| :--- | :--- | :--- |
| Static bandwidth | **Unlimited** | 100 GB / month (pauses if exceeded) |
| Commercial use | **Allowed** | Non-commercial only |
| Header config | `public/_headers` (plain text) | `vercel.json` (JSON) |
| Server / cold starts | None (100% static CDN) | None |

Because `localscribe` has **zero backend** and **zero Functions/SSR**, Cloudflare Pages keeps hosting at **$0 forever** even under viral traffic.

---

## Build Settings (Cloudflare Pages)

- **Framework preset:** Vite (or None)
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Node version:** Pin an LTS version (e.g., `22`) and verify parity with GitHub Actions CI before deploying (local machine is on Node `v26.5.0`).
- **Resolution verified (Step 17):** `src/worker/whisper.worker.ts` sets `env.useWasmCache = true` and `env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'`, `vite.config.ts` strips the duplicate `27.4 MiB` `.wasm` asset via `stripBundledOrtWasm()`, and `public/_headers` allows `https://cdn.jsdelivr.net`. Total `dist/assets/` shrank from **~28.5 MB** to **~852 KB** (`141 ms` build)!

---

## Planned Security & Isolation Headers (`public/_headers`)

To be created, tested against Hugging Face model fetches, and verified in Phase 7 & Phase 9:

- `Cross-Origin-Opener-Policy: same-origin`
- `Cross-Origin-Embedder-Policy: credentialless` *(enables `SharedArrayBuffer` for multi-threaded WASM while allowing cross-origin Hugging Face weight downloads without explicit CORP headers)*
- `Content-Security-Policy` *(strictly locking `default-src`, `script-src`, and `connect-src` — verified so WASM + Web Worker + Hugging Face redirects work with zero unintended origins)*
- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: no-referrer`
- `Permissions-Policy: camera=(), geolocation=(), microphone=(self)`

---

## Post-Deploy Verification Results (2026-12-29)

- [x] Live HTTPS URL loads with **`HTTP/2 200`**: `https://localscribe.amankhan34356.workers.dev`
- [x] `curl -sI https://localscribe.amankhan34356.workers.dev` verified **all 7 headers live**:
  - `content-security-policy`: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self' https://huggingface.co https://*.huggingface.co https://*.hf.co https://cdn.jsdelivr.net blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`
  - `cross-origin-opener-policy: same-origin`
  - `cross-origin-embedder-policy: credentialless`
  - `permissions-policy: camera=(), geolocation=(), microphone=(self)`
  - `referrer-policy: no-referrer`
  - `x-content-type-options: nosniff`
  - `x-frame-options: DENY`
- [x] Public access left open (Cloudflare Zero Trust **Access** kept OFF to preserve zero-login promise).
- [ ] Confirm `globalThis.crossOriginIsolated === true`, zero CSP console errors, mic transcription, and offline reload in Chrome on the live URL.
