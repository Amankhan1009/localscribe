import { useCallback, useEffect, useRef, useState } from 'react'
import { AudioPlayerBar } from './components/AudioPlayerBar'
import { CapabilityBanner } from './components/CapabilityBanner'
import { InputTabs } from './components/InputTabs'
import { ModelControls, type AggregateProgress } from './components/ModelControls'
import { NotesPanel } from './components/NotesPanel'
import { TelemetryPanel } from './components/TelemetryPanel'
import { TranscriptView } from './components/TranscriptView'
import { detectDeviceCapabilities, type DeviceCapabilities } from './core/capabilities'
import { formatDisplayTimestamp, type TranscriptSegment } from './core/exporters'
import type { InputSource } from './core/guardrails'
import { DEFAULT_MODEL_ID, getModelPreset, type ModelId } from './core/models'
import type { InferenceMetrics } from './core/telemetry'
import { decodeMediaToWhisperAudio, type DecodedWhisperAudio } from './media/audioDecode'
import { encodePcmToWavBlob } from './media/wavEncode'
import { WhisperWorkerClient } from './worker/client'
import type { ModelProgressPayload } from './worker/protocol'

interface LoadedMedia {
  source: InputSource
  displayName: string
  decoded: DecodedWhisperAudio
  audioUrl: string
  downloadFilename: string
  downloadLabel: string
}

function buildAudioDownloadFilename(displayName: string, source: InputSource): string {
  const safeBase = displayName
    .trim()
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

  if (source === 'file') {
    const extMatch = displayName.trim().toLowerCase().match(/(\.[a-z0-9]+)$/)
    return `${safeBase || 'localscribe-audio'}${extMatch ? extMatch[1] : '.wav'}`
  }
  return `${safeBase || 'localscribe-audio'}.wav`
}

interface FileProgressEntry {
  loaded: number
  total: number
  done: boolean
}

type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'localscribe-theme'

function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Ignore storage access errors in restricted/private contexts.
  }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const PROGRESS_THROTTLE_MS = 80

export default function App() {
  const clientRef = useRef<WhisperWorkerClient | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const activeAudioUrlRef = useRef<string | null>(null)
  const fileProgressRef = useRef<Map<string, FileProgressEntry>>(new Map())
  const lastProgressEmitRef = useRef(0)
  const maxAggregatePctRef = useRef(0)

  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null)
  const [isDetecting, setIsDetecting] = useState(true)
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme)

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme)
    } catch {
      // Ignore storage access errors in restricted/private contexts.
    }
  }, [theme])

  const [selectedModelId, setSelectedModelId] = useState<ModelId>(DEFAULT_MODEL_ID)
  const [language, setLanguage] = useState('')
  const [activeSource, setActiveSource] = useState<InputSource>('file')

  const [isBusy, setIsBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [progress, setProgress] = useState<AggregateProgress | null>(null)
  const [loadedModelLabel, setLoadedModelLabel] = useState<string | null>(null)
  const [cacheSizeBytes, setCacheSizeBytes] = useState<number | null>(null)

  const [loadedMedia, setLoadedMedia] = useState<LoadedMedia | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [segments, setSegments] = useState<TranscriptSegment[]>([])
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null)
  const [fellBackToWasm, setFellBackToWasm] = useState(false)
  const [completedAtIso, setCompletedAtIso] = useState<string | undefined>(undefined)

  const resetProgressTracker = useCallback(() => {
    fileProgressRef.current.clear()
    lastProgressEmitRef.current = 0
    maxAggregatePctRef.current = 0
    setProgress(null)
  }, [])

  const handleWorkerProgress = useCallback((data: ModelProgressPayload) => {
    const fileKey = data.file ?? '__unknown__'
    const map = fileProgressRef.current
    const prev = map.get(fileKey)

    const isDone = data.status === 'done'
    const isReady = data.status === 'ready'
    if (isReady) {
      resetProgressTracker()
      return
    }

    const total =
      typeof data.total === 'number' && Number.isFinite(data.total) && data.total > 0
        ? data.total
        : (prev?.total ?? 0)
    const loaded = isDone
      ? total || prev?.loaded || 0
      : typeof data.loaded === 'number' && Number.isFinite(data.loaded) && data.loaded >= 0
        ? data.loaded
        : (prev?.loaded ?? 0)

    map.set(fileKey, { loaded, total, done: isDone || (prev?.done ?? false) })

    const now = performance.now()
    if (!isDone && data.status !== 'initiate' && now - lastProgressEmitRef.current < PROGRESS_THROTTLE_MS) {
      return
    }
    lastProgressEmitRef.current = now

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
      const rawPct = Math.min(100, (loadedBytes / totalBytes) * 100)
      // Keep the bar smooth and non-backtracking within a download batch.
      const smoothPct = Math.max(maxAggregatePctRef.current, rawPct)
      maxAggregatePctRef.current = smoothPct
      percent = smoothPct
    }

    setProgress({
      percent,
      activeFile: data.file ?? null,
      loadedBytes,
      totalBytes,
      filesDone,
      filesTotal: map.size,
    })
  }, [resetProgressTracker])

  const getClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new WhisperWorkerClient({
        onStatus: (event) => {
          setStatusMessage(event.message)
          if (event.stage === 'transcribing' || event.stage === 'fallback') {
            resetProgressTracker()
          }
        },
        onProgress: handleWorkerProgress,
      })
    }
    return clientRef.current
  }, [handleWorkerProgress, resetProgressTracker])

  useEffect(() => {
    let cancelled = false

    void detectDeviceCapabilities().then((report) => {
      if (cancelled) return
      setCapabilities(report)
      setSelectedModelId(report.recommendedModelId)
      setIsDetecting(false)
    })

    void getClient()
      .getCacheSize()
      .then((bytes) => {
        if (!cancelled) setCacheSizeBytes(bytes)
      })
      .catch(() => {
        // Cache probing is best-effort.
      })

    return () => {
      cancelled = true
      clientRef.current?.dispose()
      // Reset ref so React 19 StrictMode remounts create a fresh worker cleanly.
      clientRef.current = null
      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current)
        activeAudioUrlRef.current = null
      }
    }
  }, [getClient])

  const preferredBackend = capabilities?.recommendedBackend ?? 'wasm'
  const hasShaderF16 = capabilities?.hasShaderF16 ?? false

  const handleError = useCallback((message: string) => {
    setErrorMessage(message)
  }, [])

  const handleLoadModel = async () => {
    setErrorMessage(null)
    resetProgressTracker()
    setIsBusy(true)
    try {
      const ready = await getClient().loadModel({
        modelId: selectedModelId,
        preferredBackend,
        hasShaderF16,
      })
      const preset = getModelPreset(ready.modelId)
      setLoadedModelLabel(
        `${preset.label} · ${ready.backendUsed.toUpperCase()} (${ready.dtypeLabel})`,
      )
      setFellBackToWasm(ready.fellBackToWasm)
      setCacheSizeBytes(ready.cacheSizeBytes)
      setStatusMessage(`Ready on ${ready.backendUsed.toUpperCase()}.`)
      resetProgressTracker()
    } catch (error) {
      resetProgressTracker()
      if (error instanceof Error && error.name === 'AbortError') {
        setStatusMessage('Cancelled.')
      } else {
        setErrorMessage(error instanceof Error ? error.message : String(error))
      }
    } finally {
      setIsBusy(false)
    }
  }

  const runTranscription = async (media: LoadedMedia) => {
    setErrorMessage(null)
    resetProgressTracker()
    setIsBusy(true)
    setStatusMessage('Transcribing locally...')
    try {
      const preset = getModelPreset(selectedModelId)
      const result = await getClient().transcribe({
        modelId: selectedModelId,
        preferredBackend,
        hasShaderF16,
        inputSource: media.source,
        audioDurationSeconds: media.decoded.durationSeconds,
        audio: media.decoded.pcm,
        language: !preset.englishOnly && language ? language : undefined,
      })

      setSegments(result.segments)
      setMetrics(result.metrics)
      setCompletedAtIso(new Date().toISOString())
      setFellBackToWasm(result.fellBackToWasm)
      setCacheSizeBytes(result.metrics.cacheSizeBytes)
      setLoadedModelLabel(
        `${preset.label} · ${result.metrics.backend.toUpperCase()} (${result.metrics.dtypeLabel})`,
      )
      setStatusMessage('Done.')
      resetProgressTracker()
    } catch (error) {
      resetProgressTracker()
      if (error instanceof Error && error.name === 'AbortError') {
        setStatusMessage('Cancelled.')
      } else {
        setErrorMessage(error instanceof Error ? error.message : String(error))
      }
    } finally {
      setIsBusy(false)
    }
  }

  const handleMediaReady = async (media: File | Blob, source: InputSource, displayName: string) => {
    setErrorMessage(null)
    setWarnings([])
    setSegments([])
    setMetrics(null)
    setCompletedAtIso(undefined)
    setIsBusy(true)
    setStatusMessage('Decoding to 16 kHz mono...')

    try {
      const decoded = await decodeMediaToWhisperAudio(media, {
        source,
        backend: preferredBackend,
        fileName: displayName,
      })

      // Use original file for audio uploads; encode universal 16 kHz WAV for mic recordings
      // and video-extracted audio (fixes WebM duration/seeking quirks in <audio>).
      const playbackBlob =
        source === 'file' ? media : encodePcmToWavBlob(decoded.pcm, decoded.sampleRate)
      const audioUrl = URL.createObjectURL(playbackBlob)
      if (activeAudioUrlRef.current) {
        URL.revokeObjectURL(activeAudioUrlRef.current)
      }
      activeAudioUrlRef.current = audioUrl

      const nextLoaded: LoadedMedia = {
        source,
        displayName,
        decoded,
        audioUrl,
        downloadFilename: buildAudioDownloadFilename(displayName, source),
        downloadLabel: source === 'file' ? 'Download audio' : 'Download WAV',
      }
      setLoadedMedia(nextLoaded)
      setWarnings(decoded.warnings)
      await runTranscription(nextLoaded)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error))
      setStatusMessage(null)
      setIsBusy(false)
    }
  }

  const handleCancel = () => {
    clientRef.current?.cancel()
    resetProgressTracker()
    setStatusMessage('Cancelled.')
    setIsBusy(false)
  }

  const handleClearCache = async () => {
    setErrorMessage(null)
    resetProgressTracker()
    setIsBusy(true)
    try {
      const deleted = await getClient().clearCache()
      setLoadedModelLabel(null)
      setCacheSizeBytes(0)
      setStatusMessage(deleted ? 'Cache cleared.' : 'Cache was already empty.')
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setIsBusy(false)
    }
  }

  const handleSeek = useCallback((seconds: number) => {
    const el = audioRef.current
    if (!el || !Number.isFinite(seconds) || seconds < 0) return
    el.currentTime = seconds
    void el.play().catch(() => {
      // Autoplay might be blocked; seeking still updates the playhead cleanly.
    })
  }, [])

  const refreshCacheSize = useCallback(() => {
    void getClient()
      .getCacheSize()
      .then((bytes) => setCacheSizeBytes(bytes))
      .catch(() => {
        // Cache probing is best-effort.
      })
  }, [getClient])

  const exportMeta = {
    sourceName: loadedMedia?.displayName,
    modelRepoId: metrics?.modelRepoId,
    backend: metrics?.backend,
    durationSeconds: loadedMedia?.decoded.durationSeconds,
    createdAtIso: completedAtIso,
  }

  return (
    <div className="studio-shell">
      <header className="topbar">
        <div className="topbar-left">
          <h1 className="wordmark">localscribe</h1>
          <span className="wordmark-sub">On-device Whisper transcription</span>
        </div>

        <div className="topbar-right">
          {capabilities && (
            <span className="status-inline mono">
              <span
                className={`status-dot ${capabilities.webgpuAvailable ? '' : 'status-dot-warn'}`}
                aria-hidden="true"
              />
              {capabilities.webgpuAvailable ? 'WebGPU' : 'WASM'}
              {capabilities.adapterLabel && (
                <span className="status-adapter"> · {capabilities.adapterLabel}</span>
              )}
            </span>
          )}
          <span className="status-inline status-local-label">Local only</span>
          <button
            type="button"
            className="theme-toggle"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          >
            {theme === 'dark' ? (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
              </svg>
            )}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="rail" aria-label="Controls">
          <InputTabs
            activeSource={activeSource}
            onSourceChange={setActiveSource}
            disabled={isBusy || isDetecting || (capabilities !== null && !capabilities.canRunInference)}
            onMediaReady={(media, source, displayName) =>
              void handleMediaReady(media, source, displayName)
            }
            onError={handleError}
          />

          <ModelControls
            selectedModelId={selectedModelId}
            onSelectModel={(id) => {
              setSelectedModelId(id)
              setLoadedModelLabel(null)
            }}
            language={language}
            onLanguageChange={setLanguage}
            isBusy={isBusy || isDetecting}
            isLoaded={Boolean(loadedModelLabel)}
            loadedLabel={loadedModelLabel}
            cacheSizeBytes={cacheSizeBytes}
            statusMessage={statusMessage}
            progress={progress}
            onLoadModel={() => void handleLoadModel()}
            onCancel={handleCancel}
            onClearCache={() => void handleClearCache()}
          />

          <TelemetryPanel
            metrics={metrics}
            fellBackToWasm={fellBackToWasm}
            cacheSizeBytes={cacheSizeBytes}
          />

          <CapabilityBanner capabilities={capabilities} isDetecting={isDetecting} />
        </aside>

        <main className="canvas">
          <div className="canvas-inner">
            {capabilities && !capabilities.canRunInference && (
              <div className="notice notice-danger" role="alert">
                Neither WebGPU nor WebAssembly is available in this browser.
              </div>
            )}

            {warnings.length > 0 && (
              <div className="notice notice-warn" role="status">
                <ul>
                  {warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            {errorMessage && (
              <div className="notice notice-danger" role="alert">
                {errorMessage}
              </div>
            )}

            {loadedMedia ? (
              <>
                <div className="doc-header">
                  <div>
                    <h2 className="doc-title">{loadedMedia.displayName}</h2>
                    <p className="doc-meta">
                      {formatDisplayTimestamp(loadedMedia.decoded.durationSeconds)} ·{' '}
                      {loadedMedia.decoded.originalChannels}ch → 16 kHz mono
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={isBusy}
                    onClick={() => void runTranscription(loadedMedia)}
                  >
                    Re-run with {getModelPreset(selectedModelId).label}
                  </button>
                </div>

                <AudioPlayerBar
                  audioRef={audioRef}
                  audioUrl={loadedMedia.audioUrl}
                  downloadFilename={loadedMedia.downloadFilename}
                  downloadLabel={loadedMedia.downloadLabel}
                />

                {segments.length > 0 ? (
                  <div className={isBusy ? 'transcript-card-busy' : undefined}>
                    <TranscriptView
                      segments={segments}
                      meta={exportMeta}
                      sourceName={loadedMedia.displayName}
                      onSeek={handleSeek}
                    />
                  </div>
                ) : (
                  <div className="empty-state" aria-live="polite">
                    <p className="empty-title">
                      {isBusy ? (statusMessage ?? 'Transcribing...') : 'Ready to transcribe'}
                    </p>
                    <p className="empty-desc">
                      {isBusy
                        ? 'Processing audio locally in a background Web Worker.'
                        : 'Click Re-run above to generate timestamped segments.'}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <div className="empty-state">
                <p className="empty-title">No transcript yet</p>
                <p className="empty-desc">
                  Choose an audio file, record from your microphone, or drop a short video in the
                  left panel. Everything runs locally on your device.
                </p>
              </div>
            )}

            <NotesPanel
              transcriptText={segments.map((s) => s.text).join(' ')}
              sourceName={loadedMedia?.displayName ?? 'localscribe'}
              preferredBackend={preferredBackend}
              hasShaderF16={hasShaderF16}
              canRunInference={capabilities === null || capabilities.canRunInference}
              onCacheUpdated={refreshCacheSize}
            />
          </div>
        </main>
      </div>
    </div>
  )
}
