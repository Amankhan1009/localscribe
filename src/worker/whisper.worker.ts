import { env, pipeline } from '@huggingface/transformers'
import type { TranscriptSegment } from '../core/exporters'
import {
  getModelPreset,
  resolveModelDtype,
  type ExecutionBackend,
  type ModelId,
  type WhisperComponentDtypes,
} from '../core/models'
import type { WorkerInMessage, WorkerOutMessage } from './protocol'

// Never probe the static host for local model files; persist HF weights in Cache API.
env.allowLocalModels = false
env.useBrowserCache = true
env.useWasmCache = true

// Pinned to match @huggingface/transformers@4.4.0's onnxruntime-web dependency (1.31.1)
// so dist/ stays well under Cloudflare Pages' 25 MiB per-file static asset limit.
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
}

const TRANSFORMERS_CACHE_NAME = 'transformers-cache'
const DEFAULT_CHUNK_LENGTH_S = 30
const DEFAULT_STRIDE_LENGTH_S = 5

interface RawWhisperChunk {
  timestamp?: [number | null, number | null]
  text?: string
}

interface RawWhisperOutput {
  text?: string
  chunks?: RawWhisperChunk[]
}

interface AsrPipelineInstance {
  (audio: Float32Array, options?: Record<string, unknown>): Promise<RawWhisperOutput>
  dispose?: () => Promise<void>
}

interface WorkerScope {
  postMessage(message: WorkerOutMessage): void
  addEventListener(type: 'message', listener: (event: MessageEvent<WorkerInMessage>) => void): void
}

const workerScope = self as unknown as WorkerScope

let activePipeline: AsrPipelineInstance | null = null
let activeModelKey: string | null = null
let activeModelId: ModelId | null = null
let activeBackend: ExecutionBackend | null = null
let activeDtypeLabel = ''
let lastLoadMs = 0

function emit(message: WorkerOutMessage): void {
  workerScope.postMessage(message)
}

function formatDtypeLabel(dtypes: WhisperComponentDtypes): string {
  return `enc:${dtypes.encoder_model} / dec:${dtypes.decoder_model_merged}`
}

function effectiveDtypes(
  modelId: ModelId,
  backend: ExecutionBackend,
  hasShaderF16: boolean,
): WhisperComponentDtypes {
  const preset = getModelPreset(modelId)
  const base = resolveModelDtype(preset, backend)
  if (backend === 'webgpu' && !hasShaderF16 && base.encoder_model === 'fp16') {
    return {
      encoder_model: 'fp32',
      decoder_model_merged: base.decoder_model_merged,
    }
  }
  return base
}

async function measureCacheBytes(): Promise<number | null> {
  if (typeof caches === 'undefined') {
    return null
  }
  try {
    const exists = await caches.has(TRANSFORMERS_CACHE_NAME)
    if (!exists) {
      return 0
    }
    const cache = await caches.open(TRANSFORMERS_CACHE_NAME)
    const requests = await cache.keys()
    let totalBytes = 0
    let sawLength = false

    for (const request of requests) {
      const response = await cache.match(request)
      const rawLen = response?.headers.get('content-length')
      if (rawLen) {
        const parsed = Number(rawLen)
        if (Number.isFinite(parsed) && parsed > 0) {
          totalBytes += parsed
          sawLength = true
        }
      }
    }

    if (requests.length > 0 && !sawLength) {
      return null
    }
    return totalBytes
  } catch {
    return null
  }
}

async function disposeActivePipeline(): Promise<void> {
  const instance = activePipeline
  activePipeline = null
  activeModelKey = null
  activeModelId = null
  activeBackend = null
  activeDtypeLabel = ''
  lastLoadMs = 0

  if (instance && typeof instance.dispose === 'function') {
    try {
      await instance.dispose()
    } catch {
      // Ignore disposal errors when switching models or recovering from WebGPU faults.
    }
  }
}

function createProgressCallback(requestId: string) {
  return (info: {
    status?: string
    file?: string
    progress?: number
    loaded?: number
    total?: number
  }) => {
    emit({
      type: 'progress',
      requestId,
      data: {
        status: info.status ?? 'loading',
        file: info.file,
        progress: info.progress,
        loaded: info.loaded,
        total: info.total,
      },
    })
  }
}

async function loadSingleBackend(
  requestId: string,
  modelId: ModelId,
  backend: ExecutionBackend,
  hasShaderF16: boolean,
): Promise<{
  instance: AsrPipelineInstance
  dtypeLabel: string
  loadMs: number
}> {
  const preset = getModelPreset(modelId)
  const dtypes = effectiveDtypes(modelId, backend, hasShaderF16)
  const dtypeLabel = formatDtypeLabel(dtypes)

  emit({
    type: 'status',
    requestId,
    stage: 'loading-model',
    message: `Loading ${preset.label} on ${backend.toUpperCase()} (${dtypeLabel})...`,
  })

  const startMs = performance.now()
  const instance = (await pipeline('automatic-speech-recognition', preset.repoId, {
    device: backend,
    dtype: {
      encoder_model: dtypes.encoder_model,
      decoder_model_merged: dtypes.decoder_model_merged,
    },
    progress_callback: createProgressCallback(requestId),
  })) as unknown as AsrPipelineInstance
  const loadMs = performance.now() - startMs

  return { instance, dtypeLabel, loadMs }
}

async function ensurePipeline(
  requestId: string,
  modelId: ModelId,
  preferredBackend: ExecutionBackend,
  hasShaderF16: boolean,
): Promise<{
  backendUsed: ExecutionBackend
  dtypeLabel: string
  modelLoadMs: number
  fellBackToWasm: boolean
}> {
  const requestedKey = `${modelId}:${preferredBackend}:${hasShaderF16 ? 'f16' : 'f32'}`
  if (activePipeline && activeModelKey === requestedKey && activeBackend && activeModelId === modelId) {
    return {
      backendUsed: activeBackend,
      dtypeLabel: activeDtypeLabel,
      modelLoadMs: lastLoadMs,
      fellBackToWasm: preferredBackend === 'webgpu' && activeBackend === 'wasm',
    }
  }

  await disposeActivePipeline()

  let backendUsed: ExecutionBackend = preferredBackend
  let fellBackToWasm = false
  let loaded: { instance: AsrPipelineInstance; dtypeLabel: string; loadMs: number }

  try {
    loaded = await loadSingleBackend(requestId, modelId, preferredBackend, hasShaderF16)
  } catch (error) {
    if (preferredBackend !== 'webgpu') {
      throw error
    }

    const reason = error instanceof Error ? error.message : String(error)
    fellBackToWasm = true
    backendUsed = 'wasm'
    emit({
      type: 'status',
      requestId,
      stage: 'fallback',
      message: `WebGPU failed (${reason}). Falling back to WASM (CPU)...`,
    })
    loaded = await loadSingleBackend(requestId, modelId, 'wasm', false)
  }

  activePipeline = loaded.instance
  activeModelKey = requestedKey
  activeModelId = modelId
  activeBackend = backendUsed
  activeDtypeLabel = loaded.dtypeLabel
  lastLoadMs = loaded.loadMs

  return {
    backendUsed,
    dtypeLabel: loaded.dtypeLabel,
    modelLoadMs: loaded.loadMs,
    fellBackToWasm,
  }
}

function normalizeSegments(output: RawWhisperOutput, audioDurationSeconds: number): TranscriptSegment[] {
  const chunks = Array.isArray(output.chunks) ? output.chunks : []
  const segments: TranscriptSegment[] = []

  for (const chunk of chunks) {
    const text = (chunk.text ?? '').trim()
    if (!text) continue
    const start = chunk.timestamp?.[0]
    const end = chunk.timestamp?.[1]
    segments.push({
      start: typeof start === 'number' && Number.isFinite(start) && start >= 0 ? start : 0,
      end: typeof end === 'number' && Number.isFinite(end) && end >= 0 ? end : null,
      text,
    })
  }

  if (segments.length === 0) {
    const fullText = (output.text ?? '').trim()
    if (fullText) {
      segments.push({
        start: 0,
        end: Number.isFinite(audioDurationSeconds) && audioDurationSeconds > 0 ? audioDurationSeconds : null,
        text: fullText,
      })
    }
  }

  return segments
}

workerScope.addEventListener('message', (event: MessageEvent<WorkerInMessage>) => {
  const msg = event.data

  void (async () => {
    try {
      if (msg.type === 'get-cache-size') {
        const cacheSizeBytes = await measureCacheBytes()
        emit({ type: 'cache-size', requestId: msg.requestId, cacheSizeBytes })
        return
      }

      if (msg.type === 'clear-cache') {
        emit({
          type: 'status',
          requestId: msg.requestId,
          stage: 'clearing-cache',
          message: 'Disposing model and clearing browser cache...',
        })
        await disposeActivePipeline()
        const deleted =
          typeof caches !== 'undefined' ? await caches.delete(TRANSFORMERS_CACHE_NAME) : false
        emit({ type: 'cache-cleared', requestId: msg.requestId, deleted })
        return
      }

      if (msg.type === 'load-model') {
        const ready = await ensurePipeline(
          msg.requestId,
          msg.modelId,
          msg.preferredBackend,
          msg.hasShaderF16,
        )
        const cacheSizeBytes = await measureCacheBytes()
        emit({
          type: 'model-ready',
          requestId: msg.requestId,
          modelId: msg.modelId,
          backendUsed: ready.backendUsed,
          dtypeLabel: ready.dtypeLabel,
          modelLoadMs: ready.modelLoadMs,
          cacheSizeBytes,
          fellBackToWasm: ready.fellBackToWasm,
        })
        return
      }

      if (msg.type === 'transcribe') {
        const ready = await ensurePipeline(
          msg.requestId,
          msg.modelId,
          msg.preferredBackend,
          msg.hasShaderF16,
        )
        const preset = getModelPreset(msg.modelId)

        emit({
          type: 'status',
          requestId: msg.requestId,
          stage: 'transcribing',
          message: `Transcribing locally on ${ready.backendUsed.toUpperCase()}...`,
        })

        const inferenceOptions: Record<string, unknown> = {
          chunk_length_s: DEFAULT_CHUNK_LENGTH_S,
          stride_length_s: DEFAULT_STRIDE_LENGTH_S,
          return_timestamps: true,
        }
        if (!preset.englishOnly && msg.language) {
          inferenceOptions.language = msg.language
        }

        const startMs = performance.now()
        const output = await activePipeline!(msg.audio, inferenceOptions)
        const inferenceMs = performance.now() - startMs

        const segments = normalizeSegments(output, msg.audioDurationSeconds)
        const text = (output.text ?? segments.map((s) => s.text).join(' ')).trim()
        const cacheSizeBytes = await measureCacheBytes()

        emit({
          type: 'transcript',
          requestId: msg.requestId,
          text,
          segments,
          fellBackToWasm: ready.fellBackToWasm,
          metrics: {
            inputSource: msg.inputSource,
            backend: ready.backendUsed,
            modelId: msg.modelId,
            modelRepoId: preset.repoId,
            dtypeLabel: ready.dtypeLabel,
            modelLoadMs: ready.modelLoadMs,
            audioDurationSeconds: msg.audioDurationSeconds,
            inferenceMs,
            cacheSizeBytes,
          },
        })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      emit({ type: 'error', requestId: msg.requestId, message })
    }
  })()
})