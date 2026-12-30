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
    <section className="rail-section" aria-label="Audio input">
      <div className="section-header">
        <h2 className="section-title">Input</h2>
      </div>

      <div className="segmented" role="tablist" aria-label="Input source">
        <button
          type="button"
          role="tab"
          aria-selected={activeSource === 'file'}
          className="seg-btn"
          disabled={isRecordingActive}
          onClick={() => onSourceChange('file')}
        >
          Audio
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSource === 'mic'}
          className="seg-btn"
          disabled={disabled && !isRecordingActive}
          onClick={() => onSourceChange('mic')}
        >
          Mic
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeSource === 'video'}
          className="seg-btn"
          disabled={isRecordingActive}
          onClick={() => onSourceChange('video')}
        >
          Video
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
                e.target.value = ''
              }}
            />
            <p className="dropzone-title">
              {activeSource === 'video'
                ? 'Choose or drop a video file'
                : 'Choose or drop an audio file'}
            </p>
            <p className="dropzone-hint">
              {activeSource === 'video'
                ? `${VIDEO_EXTENSIONS.join(' · ')} · max ${INPUT_LIMITS.videoMaxBytes / (1024 * 1024)}\u00A0MB / ${INPUT_LIMITS.videoMaxSeconds / 60}\u00A0min`
                : `${AUDIO_EXTENSIONS.join(' · ')} · max ${INPUT_LIMITS.audioMaxBytes / (1024 * 1024)}\u00A0MB / ${INPUT_LIMITS.audioMaxSeconds / 60}\u00A0min`}
            </p>
          </div>
        </div>
      )}

      {activeSource === 'mic' && (
        <div
          role="tabpanel"
          className={`mic-box ${recorderState === 'recording' ? 'mic-box-live' : ''}`}
        >
          <div className="mic-top">
            <span className="mic-timer">
              {recorderState === 'recording' && (
                <span className="status-dot status-dot-live" aria-hidden="true" />
              )}
              {formatDisplayTimestamp(elapsedSeconds)}
            </span>
            <span className="mic-status">
              {recorderState === 'idle' && `Max ${INPUT_LIMITS.micMaxSeconds / 60} min`}
              {recorderState === 'recording' && 'Recording'}
              {recorderState === 'paused' && 'Paused'}
            </span>
          </div>

          <div className="btn-row">
            {recorderState === 'idle' && (
              <button
                type="button"
                className="btn btn-primary"
                style={{ width: '100%' }}
                disabled={disabled}
                onClick={() => void handleStartMic()}
              >
                Start recording
              </button>
            )}

            {recorderState === 'recording' && (
              <button type="button" className="btn btn-sm" onClick={() => getRecorder().pause()}>
                Pause
              </button>
            )}

            {recorderState === 'paused' && (
              <button type="button" className="btn btn-sm" onClick={() => getRecorder().resume()}>
                Resume
              </button>
            )}

            {isRecordingActive && (
              <>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleStopMic()}
                >
                  Stop &amp; transcribe
                </button>
                <button type="button" className="btn btn-danger btn-sm" onClick={handleCancelMic}>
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
