import { env, pipeline } from '@huggingface/transformers'
import type { ExecutionBackend } from '../core/models'
import {
  NOTES_MODEL_LABEL,
  NOTES_MODEL_REPO_ID,
  buildNotesMessages,
  extractAssistantContent,
  prepareNotesInput,
  resolveNotesDtype,
} from '../core/notes'
import type { ModelProgressPayload } from './protocol'

env.allowLocalModels = false
env.useBrowserCache = true
env.useWasmCache = true
if (env.backends?.onnx?.wasm) {
  env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/'
}

export type NotesWorkerInMessage =
  | {
      type: 'summarize'
      requestId: string
      text: string
      preferredBackend: ExecutionBackend
      hasShaderF16: boolean
    }
  | {
      type: 'dispose'
      requestId: string
    }

export type NotesWorkerOutMessage =
  | {
      type: 'status'
      requestId: string
      stage: 'loading' | 'fallback' | 'generating'
      message: string
    }
  | {
      type: 'progress'
      requestId: string
      data: ModelProgressPayload
    }
  | {
      type: 'result'
      requestId: string
      markdown: string
      backendUsed: ExecutionBackend
      dtypeUsed: string
      loadMs: number
      generationMs: number
      truncated: boolean
      fellBackToWasm: boolean
    }
  | {
      type: 'disposed'
      requestId: string
    }
  | {
      type: 'error'
      requestId: string
      message: string
    }

interface TextGenPipelineInstance {
  (input: unknown, options?: Record<string, unknown>): Promise<unknown>
  dispose?: () => Promise<void>
}

interface WorkerScope {
  postMessage(message: NotesWorkerOutMessage): void
  addEventListener(type: 'message', listener: (event: MessageEvent<NotesWorkerInMessage>) => void): void
}

const workerScope = self as unknown as WorkerScope

let activeGenerator: TextGenPipelineInstance | null = null
let activeKey: string | null = null
let activeBackend: ExecutionBackend | null = null
let activeDtype = ''
let lastLoadMs = 0

function emit(message: NotesWorkerOutMessage): void {
  workerScope.postMessage(message)
}

async function disposeGenerator(): Promise<void> {
  const instance = activeGenerator
  activeGenerator = null
  activeKey = null
  activeBackend = null
  activeDtype = ''
  lastLoadMs = 0

  if (instance && typeof instance.dispose === 'function') {
    try {
      await instance.dispose()
    } catch {
      // Ignore disposal errors when switching backends or releasing VRAM.
    }
  }
}

async function loadBackend(
  requestId: string,
  backend: ExecutionBackend,
  hasShaderF16: boolean,
): Promise<{ instance: TextGenPipelineInstance; dtype: string; loadMs: number }> {
  const dtype = resolveNotesDtype(backend, hasShaderF16)
  emit({
    type: 'status',
    requestId,
    stage: 'loading',
    message: `Loading ${NOTES_MODEL_LABEL} on ${backend.toUpperCase()} (${dtype})...`,
  })

  const startMs = performance.now()
  const instance = (await pipeline('text-generation', NOTES_MODEL_REPO_ID, {
    device: backend,
    dtype,
    progress_callback: (info: {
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
    },
  })) as unknown as TextGenPipelineInstance
  const loadMs = performance.now() - startMs

  return { instance, dtype, loadMs }
}

async function ensureGenerator(
  requestId: string,
  preferredBackend: ExecutionBackend,
  hasShaderF16: boolean,
): Promise<{
  backendUsed: ExecutionBackend
  dtypeUsed: string
  loadMs: number
  fellBackToWasm: boolean
}> {
  const requestedKey = `${preferredBackend}:${hasShaderF16 ? 'f16' : 'f32'}`
  if (activeGenerator && activeKey === requestedKey && activeBackend) {
    return {
      backendUsed: activeBackend,
      dtypeUsed: activeDtype,
      loadMs: lastLoadMs,
      fellBackToWasm: preferredBackend === 'webgpu' && activeBackend === 'wasm',
    }
  }

  await disposeGenerator()

  let backendUsed: ExecutionBackend = preferredBackend
  let fellBackToWasm = false
  let loaded: { instance: TextGenPipelineInstance; dtype: string; loadMs: number }

  try {
    loaded = await loadBackend(requestId, preferredBackend, hasShaderF16)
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
    loaded = await loadBackend(requestId, 'wasm', false)
  }

  activeGenerator = loaded.instance
  activeKey = requestedKey
  activeBackend = backendUsed
  activeDtype = loaded.dtype
  lastLoadMs = loaded.loadMs

  return {
    backendUsed,
    dtypeUsed: loaded.dtype,
    loadMs: loaded.loadMs,
    fellBackToWasm,
  }
}

workerScope.addEventListener('message', (event: MessageEvent<NotesWorkerInMessage>) => {
  const msg = event.data

  void (async () => {
    try {
      if (msg.type === 'dispose') {
        await disposeGenerator()
        emit({ type: 'disposed', requestId: msg.requestId })
        return
      }

      if (msg.type === 'summarize') {
        const prepared = prepareNotesInput(msg.text)
        if (!prepared.text) {
          throw new Error('Provide a transcript or paste some text first.')
        }

        const ready = await ensureGenerator(msg.requestId, msg.preferredBackend, msg.hasShaderF16)
        emit({
          type: 'status',
          requestId: msg.requestId,
          stage: 'generating',
          message: `Generating notes locally on ${ready.backendUsed.toUpperCase()}...`,
        })

        const messages = buildNotesMessages(prepared.text)
        const startMs = performance.now()
        const rawOutput = await activeGenerator!(messages, {
          max_new_tokens: 280,
          do_sample: true,
          temperature: 0.3,
          top_p: 0.9,
          repetition_penalty: 1.18,
        })
        const generationMs = performance.now() - startMs

        const markdown = extractAssistantContent(rawOutput)
        if (!markdown) {
          throw new Error('Local model returned empty output. Try again or provide clearer text.')
        }

        emit({
          type: 'result',
          requestId: msg.requestId,
          markdown,
          backendUsed: ready.backendUsed,
          dtypeUsed: ready.dtypeUsed,
          loadMs: ready.loadMs,
          generationMs,
          truncated: prepared.truncated,
          fellBackToWasm: ready.fellBackToWasm,
        })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      emit({ type: 'error', requestId: msg.requestId, message })
    }
  })()
})
