import { useEffect, useRef, useState, type DragEvent } from 'react'
import { formatDisplayTimestamp } from '../core/exporters'
import {
  AUDIO_EXTENSIONS,
  INPUT_LIMITS,
  VIDEO_EXTENSIONS,
  type InputSource,
} from '../core/guardrails'
import { MicRecorderController, type RecorderState } from '../media/micRecorder'

interface InputTabsProps {
  activeSource: InputSource
  onSourceChange: (source: InputSource) => void
  disabled: boolean
  onMediaReady: (media: File | Blob, source: InputSource, displayName: string) => void
  onError: (message: string) => void
}

export function InputTabs({
  activeSource,
  onSourceChange,
  disabled,
  onMediaReady,
  onError,
}: InputTabsProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const recorderRef = useRef<MicRecorderController | null>(null)
  const onMediaReadyRef = useRef(onMediaReady)
  const onErrorRef = useRef(onError)

  const [isDragging, setIsDragging] = useState(false)
  const [recorderState, setRecorderState] = useState<RecorderState>('idle')
  const [elapsedSeconds, setElapsedSeconds] = useState(0)

  useEffect(() => {
    onMediaReadyRef.current = onMediaReady
    onErrorRef.current = onError
  }, [onMediaReady, onError])

  useEffect(() => {
    return () => {
      recorderRef.current?.cancel()
      recorderRef.current = null
    }
  }, [])

  const getRecorder = () => {
    if (!recorderRef.current) {
      recorderRef.current = new MicRecorderController({
        onStateChange: (next) => setRecorderState(next),
        onElapsedChange: (seconds) => setElapsedSeconds(seconds),
        onMaxDurationReached: (result) => {
          onMediaReadyRef.current(
            result.blob,
            'mic',
            `mic-recording-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`,
          )
        },
        onError: (message) => onErrorRef.current(message),
      })
    }
    return recorderRef.current
  }

  const handleFilePick = (file: File | null, source: InputSource) => {
    if (!file) return
    onMediaReady(file, source, file.name)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>, source: InputSource) => {
    event.preventDefault()
    setIsDragging(false)
    if (disabled) return
    const file = event.dataTransfer.files?.[0] ?? null
    handleFilePick(file, source)
  }

  const handleStartMic = async () => {
    try {
      setElapsedSeconds(0)
      await getRecorder().start()
    } catch (error) {
      onError(error instanceof Error ? error.message : String(error))
    }
  }

  const handleStopMic = async () => {
    try {
      const result = await getRecorder().stop()
      setElapsedSeconds(0)
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
      onMediaReady(result.blob, 'mic', `mic-recording-${stamp}`)
    } catch (error) {
      onError(error instanceof Error ? error.message : String(error))
    }
  }

  const handleCancelMic = () => {
    recorderRef.current?.cancel()
    setElapsedSeconds(0)
  }

  const isRecordingActive = recorderState !== 'idle'
  const acceptExtensions =
    activeSource === 'video' ? VIDEO_EXTENSIONS.join(',') : AUDIO_EXTENSIONS.join(',')

  return (
    <section className="card" aria-label="Local input source">
      <div className="card-header">
        <h2 className="card-title">1. Choose Local Input (Zero Upload)</h2>
      </div>

      <div className="tabs" role="tablist" aria-label="Input mode">
        <button
          type="button"
          role="tab"
          aria-selected={activeSource === 'file'}
          className="tab-btn"
          disabled={isRecordingActive}
          onClick={() => onSourceChange('file')}
        >
          Audio File
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSource === 'mic'}
          className="tab-btn"
          disabled={disabled && !isRecordingActive}
          onClick={() => onSourceChange('mic')}
        >
          Live Microphone
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSource === 'video'}
          className="tab-btn"
          disabled={isRecordingActive}
          onClick={() => onSourceChange('video')}
        >
          Short Video
        </button>
      </div>

      {(activeSource === 'file' || activeSource === 'video') && (
        <div role="tabpanel">
          <div
            className={`dropzone ${isDragging ? 'dropzone-active' : ''}`}
            tabIndex={disabled ? -1 : 0}
            role="button"
            aria-disabled={disabled}
            onClick={() => {
              if (!disabled) fileInputRef.current?.click()
            }}
            onKeyDown={(e) => {
              if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                fileInputRef.current?.click()
              }
            }}
            onDragOver={(e) => {
              e.preventDefault()
              if (!disabled) setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => handleDrop(e, activeSource)}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept={acceptExtensions}
              hidden
              disabled={disabled}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null
                handleFilePick(file, activeSource)
                // Reset so selecting the same file again still triggers onChange.
                e.target.value = ''
              }}
            />
            <p style={{ margin: 0, fontWeight: 600 }}>
              {activeSource === 'video'
                ? 'Drop a short video here or click to browse'
                : 'Drop an audio file here or click to browse'}
            </p>
            <p className="muted" style={{ margin: '6px 0 0' }}>
              {activeSource === 'video'
                ? `Formats: ${VIDEO_EXTENSIONS.join(', ')} · Max ${INPUT_LIMITS.videoMaxBytes / (1024 * 1024)} MB / ${INPUT_LIMITS.videoMaxSeconds / 60} min (audio track extracted locally only)`
                : `Formats: ${AUDIO_EXTENSIONS.join(', ')} · Max ${INPUT_LIMITS.audioMaxBytes / (1024 * 1024)} MB / ${INPUT_LIMITS.audioMaxSeconds / 60} min`}
            </p>
          </div>
        </div>
      )}

      {activeSource === 'mic' && (
        <div role="tabpanel" className="mic-panel">
          <div>
            <div className="mic-timer">
              {recorderState === 'recording' && <span className="dot-live" aria-hidden="true" />}
              {formatDisplayTimestamp(elapsedSeconds)}
            </div>
            <div className="muted">
              {recorderState === 'idle' &&
                `Ready · Max ${INPUT_LIMITS.micMaxSeconds / 60} min per session`}
              {recorderState === 'recording' && 'Recording locally in browser memory...'}
              {recorderState === 'paused' && 'Paused'}
            </div>
          </div>

          <div className="btn-row">
            {recorderState === 'idle' && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={disabled}
                onClick={() => void handleStartMic()}
              >
                Start Recording
              </button>
            )}

            {recorderState === 'recording' && (
              <button type="button" className="btn" onClick={() => getRecorder().pause()}>
                Pause
              </button>
            )}

            {recorderState === 'paused' && (
              <button type="button" className="btn" onClick={() => getRecorder().resume()}>
                Resume
              </button>
            )}

            {isRecordingActive && (
              <>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleStopMic()}
                >
                  Stop &amp; Transcribe
                </button>
                <button type="button" className="btn btn-danger" onClick={handleCancelMic}>
                  Discard
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}