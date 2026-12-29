import { useCallback, useEffect, useRef, useState } from 'react'
import { CapabilityBanner } from './components/CapabilityBanner'
import { InputTabs } from './components/InputTabs'
import { ModelControls } from './components/ModelControls'
import { TelemetryPanel } from './components/TelemetryPanel'
import { TranscriptView } from './components/TranscriptView'
import { detectDeviceCapabilities, type DeviceCapabilities } from './core/capabilities'
import { formatDisplayTimestamp, type TranscriptSegment } from './core/exporters'
import type { InputSource } from './core/guardrails'
import { DEFAULT_MODEL_ID, getModelPreset, type ModelId } from './core/models'
import type { InferenceMetrics } from './core/telemetry'
import { decodeMediaToWhisperAudio, type DecodedWhisperAudio } from './media/audioDecode'
import { WhisperWorkerClient } from './worker/client'
import type { ModelProgressPayload } from './worker/protocol'

interface LoadedMedia {
  source: InputSource
  displayName: string
  decoded: DecodedWhisperAudio
}

export default function App() {
  const clientRef = useRef<WhisperWorkerClient | null>(null)

  const [capabilities, setCapabilities] = useState<DeviceCapabilities | null>(null)
  const [isDetecting, setIsDetecting] = useState(true)

  const [selectedModelId, setSelectedModelId] = useState<ModelId>(DEFAULT_MODEL_ID)
  const [language, setLanguage] = useState('')
  const [activeSource, setActiveSource] = useState<InputSource>('file')

  const [isBusy, setIsBusy] = useState(false)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [progress, setProgress] = useState<ModelProgressPayload | null>(null)
  const [loadedModelLabel, setLoadedModelLabel] = useState<string | null>(null)
  const [cacheSizeBytes, setCacheSizeBytes] = useState<number | null>(null)

  const [loadedMedia, setLoadedMedia] = useState<LoadedMedia | null>(null)
  const [warnings, setWarnings] = useState<string[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const [segments, setSegments] = useState<TranscriptSegment[]>([])
  const [metrics, setMetrics] = useState<InferenceMetrics | null>(null)
  const [fellBackToWasm, setFellBackToWasm] = useState(false)
  const [completedAtIso, setCompletedAtIso] = useState<string | undefined>(undefined)

  const getClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = new WhisperWorkerClient({
        onStatus: (event) => setStatusMessage(event.message),
        onProgress: (data) => setProgress(data),
      })
    }
    return clientRef.current
  }, [])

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
    }
  }, [getClient])

  const preferredBackend = capabilities?.recommendedBackend ?? 'wasm'
  const hasShaderF16 = capabilities?.hasShaderF16 ?? false

  const handleError = useCallback((message: string) => {
    setErrorMessage(message)
  }, [])

  const handleLoadModel = async () => {
    setErrorMessage(null)
    setProgress(null)
    setIsBusy(true)
    try {
      const ready = await getClient().loadModel({
        modelId: selectedModelId,
        preferredBackend,
        hasShaderF16,
      })
      const preset = getModelPreset(ready.modelId)
      setLoadedModelLabel(
        `${preset.label} • ${ready.backendUsed.toUpperCase()} (${ready.dtypeLabel})`,
      )
      setFellBackToWasm(ready.fellBackToWasm)
      setCacheSizeBytes(ready.cacheSizeBytes)
      setStatusMessage(`Model ready on ${ready.backendUsed.toUpperCase()}.`)
      setProgress(null)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        setStatusMessage('Model loading cancelled.')
      } else {
        setErrorMessage(error instanceof Error ? error.message : String(error))
      }
    } finally {
      setIsBusy(false)
    }
  }

  const runTranscription = async (media: LoadedMedia) => {
    setErrorMessage(null)
    setProgress(null)
    setIsBusy(true)
    setStatusMessage('Starting on-device transcription...')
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
      setCompletedAtIso(new Date().toISOString())
      setFellBackToWasm(result.fellBackToWasm)
      setCacheSizeBytes(result.metrics.cacheSizeBytes)
      setLoadedModelLabel(
        `${preset.label} • ${result.metrics.backend.toUpperCase()} (${result.metrics.dtypeLabel})`,
      )
      setStatusMessage('Transcription complete (100% local).')
      setProgress(null)
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        setStatusMessage('Transcription cancelled.')
        setProgress(null)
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
    setStatusMessage(`Decoding ${displayName} locally to 16 kHz mono...`)

    try {
      const decoded = await decodeMediaToWhisperAudio(media, {
        source,
        backend: preferredBackend,
        fileName: displayName,
      })
      const nextLoaded: LoadedMedia = { source, displayName, decoded }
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
    setProgress(null)
    setStatusMessage('Cancelled and worker reset.')
    setIsBusy(false)
  }

  const handleClearCache = async () => {
    setErrorMessage(null)
    setProgress(null)
    setIsBusy(true)
    try {
      const deleted = await getClient().clearCache()
      setLoadedModelLabel(null)
      setCacheSizeBytes(0)
      setStatusMessage(
        deleted ? 'Cached models cleared from this browser.' : 'Model cache was already empty.',
      )
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setIsBusy(false)
    }
  }

  const exportMeta = {
    sourceName: loadedMedia?.displayName,
    modelRepoId: metrics?.modelRepoId,
    backend: metrics?.backend,
    durationSeconds: loadedMedia?.decoded.durationSeconds,
    createdAtIso: completedAtIso,
  }

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <h1 className="brand-title">localscribe</h1>
          <p className="brand-subtitle">
            Zero-server, offline WebGPU audio, microphone &amp; video transcription studio.
          </p>
        </div>
        <span className="privacy-pill">● Local Only · Zero Upload</span>
      </header>

      <CapabilityBanner capabilities={capabilities} isDetecting={isDetecting} />

      {capabilities && !capabilities.canRunInference && (
        <div className="alert alert-danger" role="alert">
          Neither WebGPU nor WebAssembly is available in this browser. Please use a modern Chrome,
          Edge, Safari, or Firefox release.
        </div>
      )}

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

      <InputTabs
        activeSource={activeSource}
        onSourceChange={setActiveSource}
        disabled={isBusy || isDetecting || (capabilities !== null && !capabilities.canRunInference)}
        onMediaReady={(media, source, displayName) =>
          void handleMediaReady(media, source, displayName)
        }
        onError={handleError}
      />

      {loadedMedia && (
        <section className="card" aria-label="Loaded media summary">
          <div className="card-header" style={{ marginBottom: 0 }}>
            <div>
              <strong className="mono">{loadedMedia.displayName}</strong>
              <div className="muted">
                {formatDisplayTimestamp(loadedMedia.decoded.durationSeconds)} · decoded from{' '}
                {loadedMedia.decoded.originalSampleRate} Hz / {loadedMedia.decoded.originalChannels}ch
                → 16 kHz mono
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isBusy}
              onClick={() => void runTranscription(loadedMedia)}
            >
              Re-transcribe with {getModelPreset(selectedModelId).label}
            </button>
          </div>
        </section>
      )}

      {warnings.length > 0 && (
        <div className="alert alert-warn" role="status">
          <ul className="alert-list">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {errorMessage && (
        <div className="alert alert-danger" role="alert">
          {errorMessage}
        </div>
      )}

      <TranscriptView
        segments={segments}
        meta={exportMeta}
        sourceName={loadedMedia?.displayName ?? 'localscribe-transcript'}
      />

      <TelemetryPanel
        metrics={metrics}
        fellBackToWasm={fellBackToWasm}
        cacheSizeBytes={cacheSizeBytes}
      />

      <footer className="footer-note">
        localscribe runs 100% in your browser · No backend · No analytics · No uploads
      </footer>
    </main>
  )
}