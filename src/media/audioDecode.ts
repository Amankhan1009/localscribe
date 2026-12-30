import {
  validateAudioFile,
  validateDuration,
  validateVideoFile,
  type InputSource,
} from '../core/guardrails'
import type { ExecutionBackend } from '../core/models'

export const WHISPER_SAMPLE_RATE = 16_000

export interface DecodedWhisperAudio {
  pcm: Float32Array
  durationSeconds: number
  originalSampleRate: number
  originalChannels: number
  sampleRate: number
  warnings: string[]
}

export interface DecodeOptions {
  source: InputSource
  backend: ExecutionBackend
  fileName?: string
}

const METADATA_PROBE_TIMEOUT_MS = 5_000

function formatDecodeError(source: InputSource, error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error)
  if (source === 'video') {
    return `Could not extract audio from this video. It may have no audio track or use a codec your browser cannot decode (e.g., AC-3/DTS). Details: ${raw}`
  }
  return `Could not decode audio data. The file may be corrupted or use an unsupported codec. Details: ${raw}`
}

/**
 * Best-effort video duration check BEFORE decodeAudioData allocates uncompressed PCM RAM.
 * Always revokes the object URL and clears the element src to avoid pinning video bytes in memory.
 */
async function probeVideoDuration(blob: Blob): Promise<number | null> {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    return null
  }

  const objectUrl = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.preload = 'metadata'
  video.muted = true

  try {
    const duration = await new Promise<number | null>((resolve) => {
      let settled = false
      const finish = (value: number | null) => {
        if (settled) return
        settled = true
        window.clearTimeout(timer)
        resolve(value)
      }

      const timer = window.setTimeout(() => finish(null), METADATA_PROBE_TIMEOUT_MS)

      video.addEventListener(
        'loadedmetadata',
        () => {
          const d = video.duration
          finish(Number.isFinite(d) && d > 0 ? d : null)
        },
        { once: true },
      )

      video.addEventListener('error', () => finish(null), { once: true })
      video.src = objectUrl
    })

    return duration
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(objectUrl)
  }
}

async function resampleToMono16kHz(decoded: AudioBuffer): Promise<Float32Array> {
  // Fast path: already 16 kHz mono — copy into a standalone transferable Float32Array.
  if (decoded.sampleRate === WHISPER_SAMPLE_RATE && decoded.numberOfChannels === 1) {
    return new Float32Array(decoded.getChannelData(0))
  }

  const targetLength = Math.max(1, Math.ceil(decoded.duration * WHISPER_SAMPLE_RATE))
  const offlineContext = new OfflineAudioContext(1, targetLength, WHISPER_SAMPLE_RATE)

  const sourceNode = offlineContext.createBufferSource()
  sourceNode.buffer = decoded
  sourceNode.connect(offlineContext.destination)
  sourceNode.start(0)

  const rendered = await offlineContext.startRendering()
  // Copy out of the rendered AudioBuffer so only the compact mono Float32Array stays referenced.
  return new Float32Array(rendered.getChannelData(0))
}

export async function decodeMediaToWhisperAudio(
  input: File | Blob,
  options: DecodeOptions,
): Promise<DecodedWhisperAudio> {
  const warnings: string[] = []
  const fileName =
    options.fileName ?? (input instanceof File ? input.name : `recording.${options.source}.webm`)

  // 1. Pre-decode guardrails for uploaded files / videos.
  if (options.source === 'file') {
    const fileCheck = validateAudioFile({
      name: fileName,
      size: input.size,
      type: input.type,
    })
    if (!fileCheck.ok) {
      throw new Error(fileCheck.error ?? 'Invalid audio file.')
    }
    if (fileCheck.warning) warnings.push(fileCheck.warning)
  } else if (options.source === 'video') {
    const videoCheck = validateVideoFile({
      name: fileName,
      size: input.size,
      type: input.type,
    })
    if (!videoCheck.ok) {
      throw new Error(videoCheck.error ?? 'Invalid video file.')
    }
    if (videoCheck.warning) warnings.push(videoCheck.warning)

    const probedDuration = await probeVideoDuration(input)
    if (probedDuration !== null) {
      const preDurationCheck = validateDuration(probedDuration, 'video', options.backend)
      if (!preDurationCheck.ok) {
        throw new Error(preDurationCheck.error ?? 'Video exceeds safe duration limit.')
      }
      if (preDurationCheck.warning) warnings.push(preDurationCheck.warning)
    }
  } else if (input.size <= 0) {
    throw new Error('Recorded microphone audio is empty (0 bytes).')
  }

  // 2. Decode directly at Whisper's 16 kHz sample rate when supported to avoid double-resampling
  //    (e.g., 16 kHz WAV -> 48 kHz hardware rate -> 16 kHz). Always close AudioContext in finally.
  let audioContext: AudioContext
  try {
    audioContext = new AudioContext({ sampleRate: WHISPER_SAMPLE_RATE })
  } catch {
    audioContext = new AudioContext()
  }
  let decoded: AudioBuffer
  try {
    const arrayBuffer = await input.arrayBuffer()
    try {
      decoded = await audioContext.decodeAudioData(arrayBuffer)
    } catch (error) {
      throw new Error(formatDecodeError(options.source, error))
    }
  } finally {
    await audioContext.close().catch(() => {
      // Ignore close errors if context was already suspended/closed by the browser.
    })
  }

  // 3. Validate actual decoded duration (catches files where metadata probe was unavailable).
  const durationCheck = validateDuration(decoded.duration, options.source, options.backend)
  if (!durationCheck.ok) {
    throw new Error(durationCheck.error ?? 'Audio duration exceeds safe limit.')
  }
  if (durationCheck.warning && !warnings.includes(durationCheck.warning)) {
    warnings.push(durationCheck.warning)
  }

  // 4. Downmix to mono and resample to 16 kHz Float32Array for Whisper.
  const pcm = await resampleToMono16kHz(decoded)

  return {
    pcm,
    durationSeconds: decoded.duration,
    originalSampleRate: decoded.sampleRate,
    originalChannels: decoded.numberOfChannels,
    sampleRate: WHISPER_SAMPLE_RATE,
    warnings,
  }
}