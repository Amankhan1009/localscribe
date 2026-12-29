import type { ExecutionBackend } from './models'

export type InputSource = 'file' | 'mic' | 'video'

export interface FileMetadata {
  name: string
  size: number
  type: string
}

export interface ValidationResult {
  ok: boolean
  error?: string
  warning?: string
}

const MB = 1024 * 1024

export const INPUT_LIMITS = {
  audioMaxBytes: 100 * MB,
  audioMaxSeconds: 30 * 60,
  videoMaxBytes: 150 * MB,
  videoMaxSeconds: 10 * 60,
  micMaxSeconds: 15 * 60,
  wasmSlowWarningSeconds: 10 * 60,
  largeAudioWarningBytes: 40 * MB,
} as const

export const AUDIO_EXTENSIONS = ['.wav', '.mp3', '.m4a', '.webm'] as const
export const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm'] as const

export function getFileExtension(filename: string): string {
  const trimmed = filename.trim().toLowerCase()
  const lastDot = trimmed.lastIndexOf('.')
  if (lastDot <= 0 || lastDot === trimmed.length - 1) {
    return ''
  }
  return trimmed.slice(lastDot)
}

function formatMaxMB(bytes: number): string {
  return `${Math.round(bytes / MB)} MB`
}

function formatMinutes(seconds: number): string {
  return `${Math.round(seconds / 60)} min`
}

function validateBaseFile(file: FileMetadata, maxBytes: number, label: string): ValidationResult | null {
  if (!file.name.trim()) {
    return { ok: false, error: 'Selected file is missing a filename.' }
  }
  if (!Number.isFinite(file.size) || file.size <= 0) {
    return { ok: false, error: `Selected ${label} file is empty (0 bytes).` }
  }
  if (file.size > maxBytes) {
    return {
      ok: false,
      error: `${label} file exceeds the ${formatMaxMB(maxBytes)} browser memory safety limit.`,
    }
  }
  return null
}

export function validateAudioFile(file: FileMetadata): ValidationResult {
  const baseError = validateBaseFile(file, INPUT_LIMITS.audioMaxBytes, 'Audio')
  if (baseError) return baseError

  const ext = getFileExtension(file.name)
  const mime = file.type.trim().toLowerCase()
  const extAllowed = (AUDIO_EXTENSIONS as readonly string[]).includes(ext)

  if (!extAllowed) {
    return {
      ok: false,
      error: `Unsupported audio format "${ext || 'unknown'}". Allowed: ${AUDIO_EXTENSIONS.join(', ')}.`,
    }
  }

  // Some browsers tag WebM audio recordings as video/webm or leave MIME blank for .m4a.
  const mimeAllowed = mime === '' || mime.startsWith('audio/') || mime === 'video/webm'
  if (!mimeAllowed) {
    return {
      ok: false,
      error: `File MIME type "${mime}" does not look like supported audio.`,
    }
  }

  if (file.size > INPUT_LIMITS.largeAudioWarningBytes) {
    return {
      ok: true,
      warning: 'Large audio file: decoding may take a moment and use noticeable RAM.',
    }
  }

  return { ok: true }
}

export function validateVideoFile(file: FileMetadata): ValidationResult {
  const baseError = validateBaseFile(file, INPUT_LIMITS.videoMaxBytes, 'Video')
  if (baseError) return baseError

  const ext = getFileExtension(file.name)
  const mime = file.type.trim().toLowerCase()
  const extAllowed = (VIDEO_EXTENSIONS as readonly string[]).includes(ext)

  if (!extAllowed) {
    return {
      ok: false,
      error: `Unsupported video format "${ext || 'unknown'}". Allowed: ${VIDEO_EXTENSIONS.join(', ')}.`,
    }
  }

  // Some OSes leave MIME empty for .mov files, so allow empty MIME when extension matches.
  const mimeAllowed = mime === '' || mime.startsWith('video/')
  if (!mimeAllowed) {
    return {
      ok: false,
      error: `File MIME type "${mime}" does not look like supported video.`,
    }
  }

  return {
    ok: true,
    warning:
      'Only the audio track is extracted locally. Codecs unsupported by your browser (e.g., AC-3) will fail cleanly.',
  }
}

export function validateDuration(
  seconds: number,
  source: InputSource,
  backend: ExecutionBackend,
): ValidationResult {
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return { ok: false, error: 'Audio duration is invalid or empty (0 seconds).' }
  }

  const maxSeconds =
    source === 'video'
      ? INPUT_LIMITS.videoMaxSeconds
      : source === 'mic'
        ? INPUT_LIMITS.micMaxSeconds
        : INPUT_LIMITS.audioMaxSeconds

  if (seconds > maxSeconds) {
    const label = source === 'video' ? 'Video' : source === 'mic' ? 'Microphone recording' : 'Audio'
    return {
      ok: false,
      error: `${label} exceeds the ${formatMinutes(maxSeconds)} limit for safe client-side processing.`,
    }
  }

  if (backend === 'wasm' && seconds > INPUT_LIMITS.wasmSlowWarningSeconds) {
    return {
      ok: true,
      warning: 'Running on CPU (WASM) for audio over 10 minutes may be slow. Consider Whisper Tiny.',
    }
  }

  return { ok: true }
}