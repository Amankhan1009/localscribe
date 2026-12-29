import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Cross-origin isolation enables SharedArrayBuffer for multi-threaded WASM fallback.
// 'credentialless' avoids blocking Hugging Face model fetches that lack CORP headers.
const crossOriginIsolationHeaders = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
}

// Drop the duplicate 27.4 MiB onnxruntime-web WASM asset from dist/ because
// whisper.worker.ts loads the pinned 1.31.1 binary via jsDelivr + env.useWasmCache.
function stripBundledOrtWasm(): Plugin {
  return {
    name: 'strip-bundled-ort-wasm',
    apply: 'build',
    generateBundle(_options, bundle) {
      for (const fileName of Object.keys(bundle)) {
        if (fileName.endsWith('.wasm') && fileName.includes('ort-wasm')) {
          delete bundle[fileName]
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), stripBundledOrtWasm()],
  server: {
    headers: crossOriginIsolationHeaders,
  },
  preview: {
    headers: crossOriginIsolationHeaders,
  },
  worker: {
    format: 'es',
  },
  build: {
    target: 'esnext',
  },
})
