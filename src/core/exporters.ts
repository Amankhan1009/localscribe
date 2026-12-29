import type { ExecutionBackend } from './models'

export interface TranscriptSegment {
  start: number
  end: number | null
  text: string
}

export interface TranscriptExportMeta {
  sourceName?: string
  modelRepoId?: string
  backend?: ExecutionBackend
  durationSeconds?: number
  createdAtIso?: string
}

export type ExportFormat = 'txt' | 'md' | 'srt' | 'json'

export const EXPORT_MIME_TYPES: Record<ExportFormat, string> = {
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  srt: 'application/x-subrip;charset=utf-8',
  json: 'application/json;charset=utf-8',
}

function clampSeconds(seconds: number): number {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return 0
  }
  return seconds
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function pad3(value: number): string {
  return String(value).padStart(3, '0')
}

export function formatDisplayTimestamp(seconds: number): string {
  const totalSeconds = Math.floor(clampSeconds(seconds))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60

  if (hours > 0) {
    return `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)}`
  }
  return `${pad2(minutes)}:${pad2(secs)}`
}

export function formatSrtTimestamp(seconds: number): string {
  // Round to integer milliseconds first so 59.9999 becomes 00:01:00,000 (not 00:00:59,1000).
  const totalMs = Math.round(clampSeconds(seconds) * 1000)
  const hours = Math.floor(totalMs / 3_600_000)
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000)
  const secs = Math.floor((totalMs % 60_000) / 1000)
  const ms = totalMs % 1000

  return `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)},${pad3(ms)}`
}

function cleanSegments(segments: readonly TranscriptSegment[]): TranscriptSegment[] {
  return segments
    .map((segment) => ({
      start: clampSeconds(segment.start),
      end: segment.end === null ? null : clampSeconds(segment.end),
      text: segment.text.trim(),
    }))
    .filter((segment) => segment.text.length > 0)
}

function resolveSegmentEnd(
  segment: TranscriptSegment,
  nextSegment: TranscriptSegment | undefined,
  fallbackDurationSeconds?: number,
): number {
  if (segment.end !== null && segment.end > segment.start) {
    return segment.end
  }
  if (nextSegment && nextSegment.start > segment.start) {
    return nextSegment.start
  }
  if (
    fallbackDurationSeconds !== undefined &&
    Number.isFinite(fallbackDurationSeconds) &&
    fallbackDurationSeconds > segment.start
  ) {
    return fallbackDurationSeconds
  }
  return segment.start + 2
}

export function exportAsTxt(segments: readonly TranscriptSegment[]): string {
  return cleanSegments(segments)
    .map((segment) => segment.text)
    .join('\n\n')
}

export function exportAsMarkdown(
  segments: readonly TranscriptSegment[],
  meta?: TranscriptExportMeta,
): string {
  const cleaned = cleanSegments(segments)
  const lines: string[] = ['# Transcript']

  const metaLines: string[] = []
  if (meta?.sourceName) metaLines.push(`- **Source:** ${meta.sourceName}`)
  if (meta?.modelRepoId) metaLines.push(`- **Model:** \`${meta.modelRepoId}\``)
  if (meta?.backend) metaLines.push(`- **Backend:** \`${meta.backend.toUpperCase()}\``)
  if (meta?.durationSeconds !== undefined && Number.isFinite(meta.durationSeconds)) {
    metaLines.push(`- **Duration:** ${formatDisplayTimestamp(meta.durationSeconds)}`)
  }
  if (meta?.createdAtIso) metaLines.push(`- **Generated:** ${meta.createdAtIso}`)

  if (metaLines.length > 0) {
    lines.push('', ...metaLines)
  }

  lines.push('')

  for (let i = 0; i < cleaned.length; i += 1) {
    const segment = cleaned[i]
    const end = resolveSegmentEnd(segment, cleaned[i + 1], meta?.durationSeconds)
    lines.push(`**[${formatDisplayTimestamp(segment.start)} – ${formatDisplayTimestamp(end)}]** ${segment.text}`, '')
  }

  return lines.join('\n').trimEnd() + '\n'
}

export function exportAsSrt(
  segments: readonly TranscriptSegment[],
  fallbackDurationSeconds?: number,
): string {
  const cleaned = cleanSegments(segments)
  const blocks: string[] = []

  for (let i = 0; i < cleaned.length; i += 1) {
    const segment = cleaned[i]
    const end = resolveSegmentEnd(segment, cleaned[i + 1], fallbackDurationSeconds)
    blocks.push(
      `${i + 1}\n${formatSrtTimestamp(segment.start)} --> ${formatSrtTimestamp(end)}\n${segment.text}`,
    )
  }

  return blocks.length > 0 ? `${blocks.join('\n\n')}\n` : ''
}

export function exportAsJson(
  segments: readonly TranscriptSegment[],
  meta?: TranscriptExportMeta,
): string {
  const cleaned = cleanSegments(segments)
  const payload = {
    meta: meta ?? {},
    text: cleaned.map((segment) => segment.text).join(' '),
    segments: cleaned,
  }
  return `${JSON.stringify(payload, null, 2)}\n`
}

export function exportTranscript(
  format: ExportFormat,
  segments: readonly TranscriptSegment[],
  meta?: TranscriptExportMeta,
): string {
  switch (format) {
    case 'txt':
      return exportAsTxt(segments)
    case 'md':
      return exportAsMarkdown(segments, meta)
    case 'srt':
      return exportAsSrt(segments, meta?.durationSeconds)
    case 'json':
      return exportAsJson(segments, meta)
  }
}

export function sanitizeExportFilename(baseName: string, format: ExportFormat): string {
  const trimmed = baseName.trim()
  const withoutExtension = trimmed.replace(/\.[^/.]+$/, '')
  const safe = withoutExtension
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

  return `${safe || 'localscribe-transcript'}.${format}`
}