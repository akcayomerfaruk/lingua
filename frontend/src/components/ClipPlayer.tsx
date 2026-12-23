import { useRef, useState } from 'react'
import { AudioPlayer } from './AudioPlayer'

export function ClipPlayer({
  src,
  title,
  disabled = false,
  onError,
}: {
  src: string
  title: string
  disabled?: boolean
  onError?: () => void
}) {
  const audio = useRef<HTMLAudioElement>(null),
    [speed, setSpeed] = useState(1),
    [version, setVersion] = useState(0)
  return (
    <AudioPlayer
      key={`${src}:${version}`}
      src={src}
      title={title}
      audioRef={audio}
      speed={speed}
      position={0}
      onSpeed={setSpeed}
      disabled={disabled}
      onReload={() => setVersion((v) => v + 1)}
      onError={onError}
    />
  )
}
