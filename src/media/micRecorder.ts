import { INPUT_LIMITS } from '../core/guardrails'

export type RecorderState = 'idle' | 'recording' | 'paused'

export interface RecordedAudioResult {
  blob: Blob
  mimeType: string
  durationSeconds: number
}

export interface MicRecorderCallbacks {
  onStateChange?: (state: RecorderState) => void
  onElapsedChange?: (elapsedSeconds: number) => void
  onMaxDurationReached?: (result: RecordedAudioResult) => void
  onError?: (message: string) => void
}

const PREFERRED_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
] as const

const TIMER_TICK_MS = 250
const CHUNK_TIMESLICE_MS = 250

export function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined
  }
  return PREFERRED_MIME_TYPES.find((mime) => MediaRecorder.isTypeSupported(mime))
}

export function formatMicError(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'Microphone permission was denied. Allow microphone access in your browser site settings and try again.'
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'No microphone was found on this device.'
      case 'NotReadableError':
      case 'TrackStartError':
        return 'Microphone is busy or blocked by another application. Close other mic apps and retry.'
      case 'SecurityError':
        return 'Microphone recording requires a secure context (HTTPS or localhost).'
    }
  }
  const raw = error instanceof Error ? error.message : String(error)
  return `Microphone recording failed: ${raw}`
}

function stopStreamTracks(stream: MediaStream | null): void {
  if (!stream) return
  for (const track of stream.getTracks()) {
    try {
      track.stop()
    } catch {
      // Ignore stop errors if track already ended.
    }
  }
}

export class MicRecorderController {
  private mediaStream: MediaStream | null = null
  private mediaRecorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private state: RecorderState = 'idle'
  private mimeType = ''
  private accumulatedMs = 0
  private segmentStartedAtMs: number | null = null
  private timerId: number | null = null
  private maxDurationHandled = false
  private readonly callbacks: MicRecorderCallbacks

  constructor(callbacks: MicRecorderCallbacks = {}) {
    this.callbacks = callbacks
  }

  getState(): RecorderState {
    return this.state
  }

  getElapsedSeconds(): number {
    const liveMs =
      this.segmentStartedAtMs !== null ? Math.max(0, Date.now() - this.segmentStartedAtMs) : 0
    return (this.accumulatedMs + liveMs) / 1000
  }

  async start(): Promise<void> {
    if (this.state !== 'idle') {
      throw new Error('Recording is already active.')
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      throw new Error('Live microphone recording is not supported in this browser.')
    }

    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (error) {
      throw new Error(formatMicError(error))
    }

    let recorder: MediaRecorder
    try {
      const preferredMime = pickSupportedAudioMimeType()
      recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream)
      this.mimeType = recorder.mimeType || preferredMime || 'audio/webm'
    } catch (error) {
      // Guaranteed cleanup: stop mic immediately if MediaRecorder construction fails.
      stopStreamTracks(stream)
      throw new Error(formatMicError(error))
    }

    this.mediaStream = stream
    this.mediaRecorder = recorder
    this.chunks = []
    this.accumulatedMs = 0
    this.segmentStartedAtMs = Date.now()
    this.maxDurationHandled = false

    recorder.addEventListener('dataavailable', (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data)
      }
    })

    recorder.addEventListener('error', () => {
      this.cleanup()
      this.callbacks.onError?.('Unexpected microphone recording error. Recording was stopped safely.')
    })

    try {
      recorder.start(CHUNK_TIMESLICE_MS)
    } catch (error) {
      this.cleanup()
      throw new Error(formatMicError(error))
    }

    this.setState('recording')
    this.startTimer()
  }

  pause(): void {
    if (this.state !== 'recording' || !this.mediaRecorder) return
    if (this.mediaRecorder.state === 'recording') {
      this.mediaRecorder.pause()
    }
    this.commitElapsedSegment()
    this.stopTimer()
    this.setState('paused')
    this.callbacks.onElapsedChange?.(this.getElapsedSeconds())
  }

  resume(): void {
    if (this.state !== 'paused' || !this.mediaRecorder) return
    if (this.mediaRecorder.state === 'paused') {
      this.mediaRecorder.resume()
    }
    this.segmentStartedAtMs = Date.now()
    this.setState('recording')
    this.startTimer()
  }

  async stop(): Promise<RecordedAudioResult> {
    const recorder = this.mediaRecorder
    if (!recorder || this.state === 'idle') {
      throw new Error('No active microphone recording to stop.')
    }

    this.commitElapsedSegment()
    const durationSeconds = this.accumulatedMs / 1000
    const finalMimeType = this.mimeType || recorder.mimeType || 'audio/webm'

    try {
      if (recorder.state !== 'inactive') {
        await new Promise<void>((resolve) => {
          recorder.addEventListener('stop', () => resolve(), { once: true })
          recorder.stop()
        })
      }

      const blob = new Blob(this.chunks, { type: finalMimeType })
      if (blob.size === 0) {
        throw new Error('Recorded audio is empty. Please check your microphone and try again.')
      }

      return { blob, mimeType: finalMimeType, durationSeconds }
    } finally {
      this.cleanup()
    }
  }

  cancel(): void {
    const recorder = this.mediaRecorder
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop()
      } catch {
        // Ignore stop errors during cancellation.
      }
    }
    this.cleanup()
  }

  private startTimer(): void {
    this.stopTimer()
    this.timerId = window.setInterval(() => {
      const elapsed = this.getElapsedSeconds()
      this.callbacks.onElapsedChange?.(elapsed)

      if (elapsed >= INPUT_LIMITS.micMaxSeconds && !this.maxDurationHandled) {
        this.maxDurationHandled = true
        void this.stop()
          .then((result) => this.callbacks.onMaxDurationReached?.(result))
          .catch((error) => {
            const msg = error instanceof Error ? error.message : String(error)
            this.callbacks.onError?.(msg)
          })
      }
    }, TIMER_TICK_MS)
  }

  private stopTimer(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId)
      this.timerId = null
    }
  }

  private commitElapsedSegment(): void {
    if (this.segmentStartedAtMs !== null) {
      this.accumulatedMs += Math.max(0, Date.now() - this.segmentStartedAtMs)
      this.segmentStartedAtMs = null
    }
  }

  private setState(next: RecorderState): void {
    this.state = next
    this.callbacks.onStateChange?.(next)
  }

  private cleanup(): void {
    this.stopTimer()
    stopStreamTracks(this.mediaStream)
    this.mediaStream = null
    this.mediaRecorder = null
    this.chunks = []
    this.accumulatedMs = 0
    this.segmentStartedAtMs = null
    this.mimeType = ''
    this.maxDurationHandled = false
    if (this.state !== 'idle') {
      this.setState('idle')
    }
  }
}