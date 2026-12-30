import type { ExecutionBackend } from '../core/models'
import type { NotesWorkerInMessage, NotesWorkerOutMessage } from './notes.worker'
import type { ModelProgressPayload } from './protocol'

export interface NotesStatusEvent {
  stage: 'loading' | 'fallback' | 'generating'
  message: string
}

export interface NotesResult {
  markdown: string
  backendUsed: ExecutionBackend
  dtypeUsed: string
  loadMs: number
  generationMs: number
  truncated: boolean
  fellBackToWasm: boolean
}

export interface NotesClientCallbacks {
  onStatus?: (event: NotesStatusEvent) => void
  onProgress?: (data: ModelProgressPayload) => void
}

interface PendingRequest {
  resolve: (message: NotesWorkerOutMessage) => void
  reject: (error: Error) => void
}

function createAbortError(message = 'Notes generation cancelled.'): Error {
  const err = new Error(message)
  err.name = 'AbortError'
  return err
}

let counter = 0
function nextId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  counter += 1
  return `notes-${Date.now()}-${counter}`
}

export class NotesWorkerClient {
  private worker: Worker | null = null
  private readonly pending = new Map<string, PendingRequest>()
  private readonly callbacks: NotesClientCallbacks

  constructor(callbacks: NotesClientCallbacks = {}) {
    this.callbacks = callbacks
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker

    const worker = new Worker(new URL('./notes.worker.ts', import.meta.url), {
      type: 'module',
    })

    worker.addEventListener('message', (event: MessageEvent<NotesWorkerOutMessage>) => {
      const msg = event.data
      if (msg.type === 'status') {
        this.callbacks.onStatus?.({ stage: msg.stage, message: msg.message })
        return
      }
      if (msg.type === 'progress') {
        this.callbacks.onProgress?.(msg.data)
        return
      }

      const entry = this.pending.get(msg.requestId)
      if (!entry) return
      this.pending.delete(msg.requestId)

      if (msg.type === 'error') {
        entry.reject(new Error(msg.message))
        return
      }
      entry.resolve(msg)
    })

    worker.addEventListener('error', (event: ErrorEvent) => {
      this.failAllAndTerminate(new Error(event.message || 'Notes worker crashed unexpectedly.'))
    })

    worker.addEventListener('messageerror', () => {
      this.failAllAndTerminate(new Error('Failed to deserialize notes worker message.'))
    })

    this.worker = worker
    return worker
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

  private send(message: NotesWorkerInMessage): Promise<NotesWorkerOutMessage> {
    const worker = this.ensureWorker()
    return new Promise((resolve, reject) => {
      this.pending.set(message.requestId, { resolve, reject })
      worker.postMessage(message)
    })
  }

  async summarize(params: {
    text: string
    preferredBackend: ExecutionBackend
    hasShaderF16: boolean
  }): Promise<NotesResult> {
    const response = await this.send({
      type: 'summarize',
      requestId: nextId(),
      ...params,
    })

    if (response.type !== 'result') {
      throw new Error(`Unexpected notes worker response: ${response.type}`)
    }

    return {
      markdown: response.markdown,
      backendUsed: response.backendUsed,
      dtypeUsed: response.dtypeUsed,
      loadMs: response.loadMs,
      generationMs: response.generationMs,
      truncated: response.truncated,
      fellBackToWasm: response.fellBackToWasm,
    }
  }

  async releaseMemory(): Promise<void> {
    if (!this.worker) return
    try {
      await this.send({ type: 'dispose', requestId: nextId() })
    } finally {
      this.failAllAndTerminate(createAbortError('Notes worker disposed.'))
    }
  }

  cancel(): void {
    if (this.pending.size === 0 && !this.worker) return
    this.failAllAndTerminate(createAbortError())
  }

  dispose(): void {
    this.failAllAndTerminate(createAbortError('Notes worker disposed.'))
  }
}
