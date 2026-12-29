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
}

const EXPORT_FORMATS: readonly { format: ExportFormat; label: string }[] = [
  { format: 'txt', label: '.txt' },
  { format: 'md', label: '.md' },
  { format: 'srt', label: '.srt' },
  { format: 'json', label: '.json' },
] as const

export function TranscriptView({ segments, meta, sourceName }: TranscriptViewProps) {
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
    <section className="card" aria-label="Transcript and exports">
      <div className="card-header">
        <h2 className="card-title">
          Transcript ({filtered.length}
          {query.trim() ? ` of ${segments.length}` : ''} segments)
        </h2>

        <div className="btn-row">
          <button type="button" className="btn btn-sm" onClick={() => void handleCopy()}>
            {copied ? 'Copied!' : 'Copy Text'}
          </button>
          {EXPORT_FORMATS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              className="btn btn-sm"
              onClick={() => handleDownload(format)}
            >
              Export {label}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="transcript-search">Search transcript</label>
        <input
          id="transcript-search"
          type="search"
          placeholder="Filter segments by keyword..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="transcript-list">
        {filtered.length === 0 ? (
          <p className="muted" style={{ margin: '6px 0 0' }}>
            No segments match &ldquo;{query}&rdquo;.
          </p>
        ) : (
          filtered.map((segment, index) => (
            <div key={`${segment.start}-${index}`} className="segment-row">
              <span className="segment-time">
                {formatDisplayTimestamp(segment.start)}
                {segment.end !== null ? ` – ${formatDisplayTimestamp(segment.end)}` : ''}
              </span>
              <p className="segment-text">{segment.text}</p>
            </div>
          ))
        )}
      </div>
    </section>
  )
}