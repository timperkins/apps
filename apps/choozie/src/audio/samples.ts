import { audioContext } from './sound'

// Generated clips live in public/sounds. Raw bytes are fetched up front; they're
// decoded once an AudioContext exists (it can only start inside a user gesture).

const raw = new Map<string, Promise<ArrayBuffer | null>>()
const decoded = new Map<string, AudioBuffer>()
const decoding = new Map<string, Promise<AudioBuffer | null>>()

export function preload(urls: readonly string[]): void {
  for (const url of urls) fetchRaw(url)
  decodeAll(urls)
}

function fetchRaw(url: string): Promise<ArrayBuffer | null> {
  let p = raw.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
    raw.set(url, p)
  }
  return p
}

function decode(url: string): Promise<AudioBuffer | null> {
  const ctx = audioContext()
  if (!ctx) return Promise.resolve(null)
  let p = decoding.get(url)
  if (!p) {
    p = fetchRaw(url).then(async (bytes) => {
      if (!bytes) return null
      try {
        // decodeAudioData detaches its input, so hand it a copy.
        const buf = await ctx.decodeAudioData(bytes.slice(0))
        decoded.set(url, buf)
        return buf
      } catch {
        return null
      }
    })
    decoding.set(url, p)
  }
  return p
}

/** Decode anything already requested; call after the audio context unlocks. */
export function decodeAll(urls: readonly string[] = [...raw.keys()]): void {
  if (!audioContext()) return
  for (const url of urls) void decode(url)
}

export interface PlayOptions {
  gain?: number
  rate?: number
  /** Seconds from now. */
  at?: number
}

export function playSample(url: string, { gain = 1, rate = 1, at = 0 }: PlayOptions = {}): void {
  const ctx = audioContext()
  if (!ctx || ctx.state !== 'running') return
  const buf = decoded.get(url)
  if (!buf) {
    void decode(url)
    return
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = rate
  const amp = ctx.createGain()
  amp.gain.value = gain
  src.connect(amp).connect(ctx.destination)
  src.start(ctx.currentTime + at)
}

// --- Background music: at most one loop at a time. -------------------------

let wanted: { url: string; gain: number } | null = null
let current: { url: string; src: AudioBufferSourceNode; amp: GainNode } | null = null
let paused = false

/** Ask for this loop (or silence with null). Starts once audio is unlocked and decoded. */
export function setMusic(url: string | null, gain = 0.4): void {
  wanted = url ? { url, gain } : null
  syncMusic()
}

/** Pause while the page is hidden. */
export function pauseMusic(p: boolean): void {
  paused = p
  syncMusic()
}

export function syncMusic(): void {
  const ctx = audioContext()
  const target = paused ? null : wanted
  if (current && current.url !== target?.url) {
    const { src, amp } = current
    if (ctx) {
      amp.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
      src.stop(ctx.currentTime + 0.6)
    } else src.stop()
    current = null
  }
  if (!target || current || !ctx || ctx.state !== 'running') return
  const buf = decoded.get(target.url)
  if (!buf) {
    void decode(target.url).then(() => syncMusic())
    return
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  // MP3 pads both ends with a few ms of silence; skip it so the loop doesn't hiccup.
  src.loopStart = Math.min(0.03, buf.duration / 4)
  src.loopEnd = Math.max(src.loopStart + 0.1, buf.duration - 0.03)
  const amp = ctx.createGain()
  amp.gain.setValueAtTime(0, ctx.currentTime)
  amp.gain.setTargetAtTime(target.gain, ctx.currentTime, 0.25)
  src.connect(amp).connect(ctx.destination)
  src.start(ctx.currentTime, src.loopStart)
  current = { url: target.url, src, amp }
}
