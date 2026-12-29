import type { TranscriptSegment } from '../core/exporters'
import type { InputSource } from '../core/guardrails'
import type { ExecutionBackend, ModelId } from '../core/models'
import type { InferenceMetrics } from '../core/telemetry'
import type { ModelProgressPayload, WorkerInMessage, WorkerOutMessage } from './protocol'

export interface WorkerStatusEvent {
  stage: 'loading-model' | 'fallback' | 'transcribing' | 'clearing-cache'
  message: string
}

export interface WhisperClientCallbacks {
  onStatus?: (event: WorkerStatusEvent) => void
  onProgress?: (data: ModelProgressPayload) => void
}

export interface ModelReadyResult {
  modelId: ModelId
  backendUsed: ExecutionBackend
  dtypeLabel: string
  modelLoadMs: number
  cacheSizeBytes: number | null
  fellBackToWasm: boolean
}

export interface TranscribeParams {
  modelId: ModelId
  preferredBackend: ExecutionBackend
  hasShaderF16: boolean
  inputSource: InputSource
  audioDurationSeconds: number
  audio: Float32Array
  language?: string
}

export interface TranscribeResult {
  text: string
  segments: TranscriptSegment[]
  metrics: InferenceMetrics
  fellBackToWasm: boolean
}

interface PendingRequest {
  resolve: (message: WorkerOutMessage) => void
  reject: (error: Error) => void
}

function createAbortError(message = 'Operation cancelled.'): Error {
  const err = new Error(message)
  err.name = 'AbortError'
  return err
}

let fallbackCounter = 0
function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  fallbackCounter += 1
  return `req-${Date.now()}-${fallbackCounter}`
}

export class WhisperWorkerClient {
  private worker: Worker | null = null
  private readonly pending = new Map<string, PendingRequest>()
  private readonly callbacks: WhisperClientCallbacks

  constructor(callbacks: WhisperClientCallbacks = {}) {
    this.callbacks = callbacks
  }

  private ensureWorker(): Worker {
    if (this.worker) {
      return this.worker
    }

    const worker = new Worker(new URL('./whisper.worker.ts', import.meta.url), {
      type: 'module',
    })

    worker.addEventListener('message', (event: MessageEvent<WorkerOutMessage>) => {
      this.handleMessage(event.data)
    })

    worker.addEventListener('error', (event: ErrorEvent) => {
      const message = event.message || 'The transcription worker crashed unexpectedly.'
      this.failAllAndTerminate(new Error(message))
    })

    worker.addEventListener('messageerror', () => {
      this.failAllAndTerminate(new Error('Failed to deserialize message from transcription worker.'))
    })

    this.worker = worker
    return worker
  }

  private handleMessage(message: WorkerOutMessage): void {
    if (message.type === 'status') {
      this.callbacks.onStatus?.({ stage: message.stage, message: message.message })
      return
    }

    if (message.type === 'progress') {
      this.callbacks.onProgress?.(message.data)
      return
    }

    const entry = this.pending.get(message.requestId)
    if (!entry) {
      return
    }
    this.pending.delete(message.requestId)

    if (message.type === 'error') {
      entry.reject(new Error(message.message))
      return
    }

    entry.resolve(message)
  }

  private failAllAndTerminate(error: Error): void {
    for (const entry of this.pending.values()) {
      entry.reject(error)
    }
    this.pending.clear()

    if (this.worker) {
      this.worker.terminate()
      this.worker = null
    }
  }

  private sendRequest(
    message: WorkerInMessage,
    transfer: Transferable[] = [],
  ): Promise<WorkerOutMessage> {
    const worker = this.ensureWorker()
    return new Promise<WorkerOutMessage>((resolve, reject) => {
      this.pending.set(message.requestId, { resolve, reject })
      if (transfer.length > 0) {
        worker.postMessage(message, transfer)
      } else {
        worker.postMessage(message)
      }
    })
  }

  async loadModel(params: {
    modelId: ModelId
    preferredBackend: ExecutionBackend
    hasShaderF16: boolean
  }): Promise<ModelReadyResult> {
    const requestId = generateRequestId()
    const response = await this.sendRequest({
      type: 'load-model',
      requestId,
      ...params,
    })

    if (response.type !== 'model-ready') {
      throw new Error(`Unexpected worker response: ${response.type}`)
    }

    return {
      modelId: response.modelId,
      backendUsed: response.backendUsed,
      dtypeLabel: response.dtypeLabel,
      modelLoadMs: response.modelLoadMs,
      cacheSizeBytes: response.cacheSizeBytes,
      fellBackToWasm: response.fellBackToWasm,
    }
  }

  async transcribe(params: TranscribeParams): Promise<TranscribeResult> {
    const requestId = generateRequestId()
    // Copy before transferring so the caller's PCM stays intact for model switching / benchmarks.
    const audioCopy = new Float32Array(params.audio)

    const response = await this.sendRequest(
      {
        type: 'transcribe',
        requestId,
        modelId: params.modelId,
        preferredBackend: params.preferredBackend,
        hasShaderF16: params.hasShaderF16,
        inputSource: params.inputSource,
        audioDurationSeconds: params.audioDurationSeconds,
        audio: audioCopy,
        language: params.language,
      },
      [audioCopy.buffer],
    )

    if (response.type !== 'transcript') {
      throw new Error(`Unexpected worker response: ${response.type}`)
    }

    return {
      text: response.text,
      segments: response.segments,
      metrics: response.metrics,
      fellBackToWasm: response.fellBackToWasm,
    }
  }

  async getCacheSize(): Promise<number | null> {
    const requestId = generateRequestId()
    const response = await this.sendRequest({ type: 'get-cache-size', requestId })
    if (response.type !== 'cache-size') {
      throw new Error(`Unexpected worker response: ${response.type}`)
    }
    return response.cacheSizeBytes
  }

  async clearCache(): Promise<boolean> {
    const requestId = generateRequestId()
    const response = await this.sendRequest({ type: 'clear-cache', requestId })
    if (response.type !== 'cache-cleared') {
      throw new Error(`Unexpected worker response: ${response.type}`)
    }
    return response.deleted
  }

  cancel(): void {
    if (this.pending.size === 0 && !this.worker) {
      return
    }
    this.failAllAndTerminate(createAbortError())
  }

  dispose(): void {
    this.failAllAndTerminate(createAbortError('Worker disposed.'))
  }
}