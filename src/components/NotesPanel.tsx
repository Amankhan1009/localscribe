import { useCallback, useEffect, useRef, useState } from 'react'
import { sanitizeExportFilename } from '../core/exporters'
import type { ExecutionBackend } from '../core/models'
import { MAX_NOTES_INPUT_CHARS, NOTES_MODEL_LABEL, NOTES_MODEL_REPO_ID } from '../core/notes'
import { formatBytes, formatDurationMs } from '../core/telemetry'
import { NotesWorkerClient, type NotesResult } from '../worker/notesClient'
import type { ModelProgressPayload } from '../worker/protocol'
import type { AggregateProgress } from './ModelControls'

interface NotesPanelProps {
  transcriptText: string
  sourceName: string
  preferredBackend: ExecutionBackend
  hasShaderF16: boolean
  canRunInference: boolean
  onCacheUpdated?: () => void
}

interface FileEntry {
  loaded: number
  total: number
  done: boolean
}

const PROGRESS_THROTTLE_MS = 80

export function NotesPanel({
  transcriptText,
  sourceName,
  preferredBackend,
  hasShaderF16,
  canRunInference,
  onCacheUpdated,
}: NotesPanelProps) {
  const clientRef = useRef<NotesWorkerClient | null>(null)
  const fileMapRef = useRef<Map<string, FileEntry>>(new Map())
  const lastEmitRef = useRef(0)
  const maxPctRef = useRef(0)
  const copyTimerRef = useRef<number | null>(null)

  const [useTranscript, setUseTranscript] = useState(true)
  const [pastedText, setPastedText] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [progress, setProgress] = useState<AggregateProgress | null>(null)
  const [result, setResult] = useState<NotesResult | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [isModelLoaded, setIsModelLoaded] = useState(false)

  const resetProgress = useCallback(() => {
    fileMapRef.current.clear()
    lastEmitRef.current = 0
    maxPctRef.current = 0
    setProgress(null)
  }, [])

  const handleProgress = useCallback(
    (data: ModelProgressPayload) => {
      if (data.status === 'ready') {
        resetProgress()
        return
      }

      const key = data.file ?? '__unknown__'
      const map = fileMapRef.current
      const prev = map.get(key)
      const isDone = data.status === 'done'
      const total =
        typeof data.total === 'number' && Number.isFinite(data.total) && data.total > 0
          ? data.total
          : (prev?.total ?? 0)
      const loaded = isDone
        ? total || prev?.loaded || 0
        : typeof data.loaded === 'number' && Number.isFinite(data.loaded) && data.loaded >= 0
          ? data.loaded
          : (prev?.loaded ?? 0)

      map.set(key, { loaded, total, done: isDone || (prev?.done ?? false) })

      const now = performance.now()
      if (!isDone && data.status !== 'initiate' && now - lastEmitRef.current < PROGRESS_THROTTLE_MS) {
        return
      }
      lastEmitRef.current = now

      let loadedBytes = 0
      let totalBytes = 0
      let filesDone = 0
      for (const entry of map.values()) {
        loadedBytes += Math.min(entry.loaded, entry.total > 0 ? entry.total : entry.loaded)
        totalBytes += entry.total
        if (entry.done) filesDone += 1
      }

      let percent: number | null = null
      if (totalBytes > 0) {
        const smooth = Math.max(maxPctRef.current, Math.min(100, (loadedBytes / totalBytes) * 100))
        maxPctRef.current = smooth
        percent = smooth
      }

      setProgress({
        percent,
        activeFile: data.file ?? null,
        loadedBytes,
        totalBytes,
        filesDone,
        filesTotal: map.size,
      })
    },
    [resetProgress],
  )

  const getClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new NotesWorkerClient({
        onStatus: (event) => {
          setStatusMessage(event.message)
          if (event.stage === 'generating' || event.stage === 'fallback') {
            resetProgress()
          }
        },
        onProgress: handleProgress,
      })
    }
    return clientRef.current
  }, [handleProgress, resetProgress])

  useEffect(() => {
    return () => {
      clientRef.current?.dispose()
      clientRef.current = null
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const effectiveUseTranscript = useTranscript && transcriptText.trim().length > 0
  const sourceText = effectiveUseTranscript ? transcriptText : pastedText

  const handleGenerate = async () => {
    setErrorMessage(null)
    resetProgress()
    setIsBusy(true)
    setStatusMessage('Preparing local notes model...')
    try {
      const next = await getClient().summarize({
        text: sourceText,
        preferredBackend,
        hasShaderF16,
      })
      setResult(next)
      setIsModelLoaded(true)
      setStatusMessage('Notes generated locally.')
      resetProgress()
      onCacheUpdated?.()
    } catch (error) {
      resetProgress()
      if (error instanceof Error && error.name === 'AbortError') {
        setStatusMessage('Cancelled.')
      } else {
        setErrorMessage(error instanceof Error ? error.message : String(error))
        setStatusMessage(null)
      }
    } finally {
      setIsBusy(false)
    }
  }

  const handleCancel = () => {
    clientRef.current?.cancel()
    resetProgress()
    setStatusMessage('Cancelled.')
    setIsBusy(false)
  }

  const handleRelease = async () => {
    setErrorMessage(null)
    await clientRef.current?.releaseMemory()
    clientRef.current = null
    setIsModelLoaded(false)
    setStatusMessage('Notes model released from memory.')
  }

  const handleCopy = async () => {
    if (!result) return
    try {
      await navigator.clipboard.writeText(result.markdown)
      setCopied(true)
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  const handleExportMd = () => {
    if (!result) return
    const blob = new Blob([`${result.markdown}\n`], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = sanitizeExportFilename(`${sourceName}-notes`, 'md')
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.setTimeout(() => URL.revokeObjectURL(url), 100)
  }

  const pct =
    progress && progress.percent !== null && Number.isFinite(progress.percent)
      ? Math.max(0, Math.min(100, Math.round(progress.percent)))
      : null

  return (
    <section className="notes-card" aria-label="Optional on-device notes">
      <details className="disclosure">
        <summary>
          <span className="notes-summary-title">
            Notes &amp; action items <span className="subtle">(optional · v1.5 local LLM)</span>
          </span>
          <span className="section-meta">
            <span className="notes-model-meta">{NOTES_MODEL_LABEL} </span>
            <span className="disclosure-chevron" aria-hidden="true">
              ▸
            </span>
          </span>
        </summary>

        <div className="disclosure-body">
          <div className="notice notice-warn" style={{ marginBottom: 12 }}>
            Opt-in local model (<span className="mono">{NOTES_MODEL_REPO_ID}</span>).{' '}
            <strong>~935 MB one-time download</strong> (measured on WebGPU <code>q4f16</code>) into
            Browser Cache in a separate Web Worker, then runs 100% offline. Best on desktop WebGPU;
            uses extra RAM alongside Whisper.
          </div>

          {transcriptText.trim().length > 0 && (
            <div className="notes-mode-row">
              <button
                type="button"
                className={`btn btn-sm ${effectiveUseTranscript ? 'btn-primary' : ''}`}
                disabled={isBusy}
                onClick={() => setUseTranscript(true)}
              >
                Current transcript
              </button>
              <button
                type="button"
                className={`btn btn-sm ${!effectiveUseTranscript ? 'btn-primary' : ''}`}
                disabled={isBusy}
                onClick={() => setUseTranscript(false)}
              >
                Paste text
              </button>
            </div>
          )}

          {!effectiveUseTranscript && (
            <div className="field" style={{ marginBottom: 12 }}>
              <label htmlFor="notes-input">
                Private text (max {MAX_NOTES_INPUT_CHARS.toLocaleString()} chars)
              </label>
              <textarea
                id="notes-input"
                className="notes-textarea"
                rows={5}
                maxLength={MAX_NOTES_INPUT_CHARS}
                placeholder="Paste private meeting notes, interview text, or lecture notes..."
                value={pastedText}
                disabled={isBusy}
                onChange={(e) => setPastedText(e.target.value)}
              />
            </div>
          )}

          <div className="btn-row" style={{ justifyContent: 'space-between' }}>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={isBusy || !canRunInference || sourceText.trim().length === 0}
                onClick={() => void handleGenerate()}
              >
                Generate notes
              </button>
              {isBusy && (
                <button type="button" className="btn btn-danger btn-sm" onClick={handleCancel}>
                  Cancel
                </button>
              )}
              {isModelLoaded && !isBusy && (
                <button type="button" className="btn-link" onClick={() => void handleRelease()}>
                  Release LLM memory
                </button>
              )}
            </div>

            {result && (
              <div className="btn-row">
                <button type="button" className="btn btn-sm" onClick={() => void handleCopy()}>
                  {copied ? 'Copied' : 'Copy MD'}
                </button>
                <button type="button" className="btn btn-sm" onClick={handleExportMd}>
                  Export .md
                </button>
              </div>
            )}
          </div>

          {(isBusy || statusMessage || progress) && (
            <div className="progress-wrap" aria-live="polite">
              <div className="progress-top">
                <span className="progress-label">{statusMessage ?? 'Working...'}</span>
                {pct !== null && <span className="progress-pct">{pct}%</span>}
              </div>
              {(pct !== null || isBusy) && (
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pct ?? undefined}
                >
                  {pct !== null ? (
                    <div className="progress-fill" style={{ width: `${pct}%` }} />
                  ) : (
                    <div className="progress-fill-indeterminate" />
                  )}
                </div>
              )}
              {progress && progress.totalBytes > 0 && (
                <div className="progress-detail">
                  {progress.activeFile ? `${progress.activeFile.split('/').pop()} · ` : ''}
                  {formatBytes(progress.loadedBytes)} / {formatBytes(progress.totalBytes)}
                  {progress.filesTotal > 1 ? ` · ${progress.filesDone}/${progress.filesTotal} files` : ''}
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="notice notice-danger" style={{ marginTop: 12 }} role="alert">
              {errorMessage}
            </div>
          )}

          {result && (
            <div className="notes-output-wrap">
              <div className="notes-output-meta">
                <span>
                  {result.backendUsed.toUpperCase()} ({result.dtypeUsed}) · load{' '}
                  {formatDurationMs(result.loadMs)} · gen {formatDurationMs(result.generationMs)}
                  {result.fellBackToWasm ? ' · fell back to WASM' : ''}
                  {result.truncated ? ` · trimmed to ${MAX_NOTES_INPUT_CHARS.toLocaleString()} chars` : ''}
                </span>
              </div>
              <pre className="notes-output">{result.markdown}</pre>
            </div>
          )}
        </div>
      </details>
    </section>
  )
}
