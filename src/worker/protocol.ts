import type { TranscriptSegment } from '../core/exporters'
import type { InputSource } from '../core/guardrails'
import type { ExecutionBackend, ModelId } from '../core/models'
import type { InferenceMetrics } from '../core/telemetry'

export interface ModelProgressPayload {
  status: string
  file?: string
  progress?: number
  loaded?: number
  total?: number
}

export type WorkerInMessage =
  | {
      type: 'load-model'
      requestId: string
      modelId: ModelId
      preferredBackend: ExecutionBackend
      hasShaderF16: boolean
    }
  | {
      type: 'transcribe'
      requestId: string
      modelId: ModelId
      preferredBackend: ExecutionBackend
      hasShaderF16: boolean
      inputSource: InputSource
      audioDurationSeconds: number
      audio: Float32Array
      language?: string
    }
  | {
      type: 'clear-cache'
      requestId: string
    }
  | {
      type: 'get-cache-size'
      requestId: string
    }

export type WorkerOutMessage =
  | {
      type: 'status'
      requestId: string
      stage: 'loading-model' | 'fallback' | 'transcribing' | 'clearing-cache'
      message: string
    }
  | {
      type: 'progress'
      requestId: string
      data: ModelProgressPayload
    }
  | {
      type: 'model-ready'
      requestId: string
      modelId: ModelId
      backendUsed: ExecutionBackend
      dtypeLabel: string
      modelLoadMs: number
      cacheSizeBytes: number | null
      fellBackToWasm: boolean
    }
  | {
      type: 'transcript'
      requestId: string
      text: string
      segments: TranscriptSegment[]
      metrics: InferenceMetrics
      fellBackToWasm: boolean
    }
  | {
      type: 'cache-cleared'
      requestId: string
      deleted: boolean
    }
  | {
      type: 'cache-size'
      requestId: string
      cacheSizeBytes: number | null
    }
  | {
      type: 'error'
      requestId: string
      message: string
    }