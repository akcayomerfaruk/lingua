const RATE = 24000
const MAX_SECONDS = 60

/** Speech quality is enough here: one channel, 16 bits. */
export async function toWav(recording: Blob): Promise<Blob> {
  // Decoding in this context also brings the sound to its rate.
  const sound = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(
    await recording.arrayBuffer(),
  )
  const length = Math.min(sound.length, MAX_SECONDS * RATE)
  const channels = Array.from({ length: sound.numberOfChannels }, (_, index) =>
    sound.getChannelData(index),
  )
  const file = new DataView(new ArrayBuffer(44 + length * 2))
  const text = (offset: number, value: string) =>
    [...value].forEach((letter, i) => file.setUint8(offset + i, letter.charCodeAt(0)))
  text(0, 'RIFF')
  file.setUint32(4, 36 + length * 2, true)
  text(8, 'WAVE')
  text(12, 'fmt ')
  file.setUint32(16, 16, true)
  file.setUint16(20, 1, true)
  file.setUint16(22, 1, true)
  file.setUint32(24, RATE, true)
  file.setUint32(28, RATE * 2, true)
  file.setUint16(32, 2, true)
  file.setUint16(34, 16, true)
  text(36, 'data')
  file.setUint32(40, length * 2, true)
  for (let i = 0; i < length; i++) {
    const level = channels.reduce((sum, channel) => sum + channel[i], 0) / channels.length
    file.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, level)) * 32767), true)
  }
  return new Blob([file], { type: 'audio/wav' })
}
