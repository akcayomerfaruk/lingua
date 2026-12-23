export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const
let owner: { id: object; stop: () => void } | undefined

export function formatPlaybackTime(seconds: number) {
  const value = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0))
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`
}

/** Media, device speech and live output yield to the newly selected playback. */
export function claimPlayback(id: object, stop: () => void) {
  if (owner?.id !== id) owner?.stop()
  owner = { id, stop }
}
export function releasePlayback(id: object) {
  if (owner?.id === id) owner = undefined
}
