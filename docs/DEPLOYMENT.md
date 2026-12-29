# Deployment Plan — `localscribe` (`$0` Static Hosting)

> **Status:** _Planned for Phase 9._ Not deployed yet.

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
- **Resolution path verified (Step 16):** `curl -sI https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/ort-wasm-simd-threaded.asyncify.wasm` returned **`HTTP/2 200`**, `access-control-allow-origin: *`, `cross-origin-resource-policy: cross-origin`, and `immutable` 1-year caching. Pointing `env.backends.onnx.wasm.wasmPaths` to that exact pinned version (and excluding the duplicate local `.wasm` from `dist/assets/`) reduces `dist/` under Cloudflare Pages' 25 MiB limit while keeping `$0` unlimited bandwidth!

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

## Post-Deploy Verification Checklist (Phase 9)

- [ ] Live HTTPS URL loads cleanly with zero console errors.
- [ ] `curl -I <live-url>` confirms CSP, COOP, COEP, and security headers are present.
- [ ] `globalThis.crossOriginIsolated === true` in browser DevTools Console.
- [ ] Microphone permission prompt works over HTTPS and releases mic indicator after stop.
- [ ] DevTools Network tab confirms zero audio uploads and offline transcription works after caching model.
