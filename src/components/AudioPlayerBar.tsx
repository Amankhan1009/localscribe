import type { RefObject } from 'react'

interface AudioPlayerBarProps {
  audioRef: RefObject<HTMLAudioElement | null>
  audioUrl: string
  downloadFilename: string
  downloadLabel: string
}

export function AudioPlayerBar({
  audioRef,
  audioUrl,
  downloadFilename,
  downloadLabel,
}: AudioPlayerBarProps) {
  return (
    <div className="audio-bar" aria-label="Audio playback">
      <audio ref={audioRef} className="audio-el" controls preload="metadata" src={audioUrl} />
      <a className="btn btn-sm audio-download" href={audioUrl} download={downloadFilename}>
        {downloadLabel}
      </a>
    </div>
  )
}
