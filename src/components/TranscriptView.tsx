import { useEffect, useMemo, useRef, useState } from 'react'
import {
  EXPORT_MIME_TYPES,
  exportAsTxt,
  exportTranscript,
  formatDisplayTimestamp,
  sanitizeExportFilename,
  type ExportFormat,
  type TranscriptExportMeta,
  type TranscriptSegment,
} from '../core/exporters'

interface TranscriptViewProps {
  segments: readonly TranscriptSegment[]
  meta: TranscriptExportMeta
  sourceName: string
  onSeek?: (seconds: number) => void
}

const EXPORT_FORMATS: readonly { format: ExportFormat; label: string }[] = [
  { format: 'txt', label: 'TXT' },
  { format: 'md', label: 'MD' },
  { format: 'srt', label: 'SRT' },
  { format: 'json', label: 'JSON' },
] as const

export function TranscriptView({ segments, meta, sourceName, onSeek }: TranscriptViewProps) {
  const [query, setQuery] = useState('')
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return segments
    return segments.filter((segment) => segment.text.toLowerCase().includes(needle))
  }, [segments, query])

  const handleDownload = (format: ExportFormat) => {
    const content = exportTranscript(format, segments, meta)
    const blob = new Blob([content], { type: EXPORT_MIME_TYPES[format] })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = sanitizeExportFilename(sourceName, format)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    // Slight delay avoids cancelling the download in Safari before it begins.
    window.setTimeout(() => URL.revokeObjectURL(url), 100)
  }

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportAsTxt(segments))
      setCopied(true)
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  if (segments.length === 0) {
    return null
  }

  return (
    <div className="transcript-card" aria-label="Transcript">
      <div className="transcript-toolbar">
        <div className="search-wrap">
          <input
            id="transcript-search"
            type="search"
            aria-label="Search transcript"
            placeholder={
              query.trim()
                ? `${filtered.length} of ${segments.length} segments`
                : `Search ${segments.length} segments...`
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div className="btn-row">
          <button type="button" className="btn btn-sm" onClick={() => void handleCopy()}>
            {copied ? 'Copied' : 'Copy'}
          </button>
          {EXPORT_FORMATS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              className="btn btn-sm"
              onClick={() => handleDownload(format)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="transcript-body">
        {filtered.length === 0 ? (
          <p className="muted" style={{ padding: '18px 22px', margin: 0 }}>
            No matches for &ldquo;{query}&rdquo;.
          </p>
        ) : (
          filtered.map((segment, index) => (
            <div key={`${segment.start}-${index}`} className="segment-row">
              {onSeek ? (
                <button
                  type="button"
                  className="segment-time segment-time-btn"
                  title="Jump audio to this timestamp"
                  onClick={() => onSeek(segment.start)}
                >
                  {formatDisplayTimestamp(segment.start)}
                </button>
              ) : (
                <span className="segment-time">{formatDisplayTimestamp(segment.start)}</span>
              )}
              <p className="segment-text">{segment.text}</p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
