import type { Finger, Game, Phase } from '../game/machine'
import { clamp, withAlpha } from './easing'

export interface Departing {
  x: number
  y: number
  color: number
  leftAt: number
}

/** Canvas setup and drawing helpers shared by every theme's renderer. */
export abstract class BaseRenderer {
  protected readonly ctx: CanvasRenderingContext2D
  protected readonly canvas: HTMLCanvasElement
  protected w = 0
  protected h = 0
  protected lastNow = 0
  protected readonly known = new Map<number, Finger>()
  protected departing: Departing[] = []
  protected lastPhase: Phase = 'idle'
  protected readonly reducedMotion: boolean

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas 2D is not supported')
    this.ctx = ctx
    this.reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    this.w = window.innerWidth
    this.h = window.innerHeight
    this.canvas.width = Math.round(this.w * dpr)
    this.canvas.height = Math.round(this.h * dpr)
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.onResize()
  }

  protected onResize(): void {}

  abstract draw(game: Game, now: number): void

  /** Ring radius in CSS pixels, scaled down a little on tiny screens. */
  protected get radius(): number {
    return clamp(Math.min(this.w, this.h) * 0.12, 34, 52)
  }

  /** Seconds since the last frame, capped so a background tab doesn't jump. */
  protected frameDt(now: number): number {
    const dt = Math.min(0.05, (now - (this.lastNow || now)) / 1000)
    this.lastNow = now
    return dt
  }

  protected trackDepartures(game: Game, now: number, departMs: number): void {
    // Only fingers lifted mid-game fade out; a finished round clears all at once.
    const live = this.lastPhase === 'idle' || this.lastPhase === 'counting'
    for (const [id, f] of this.known) {
      if (game.fingers.has(id)) continue
      if (live) this.departing.push({ x: f.x, y: f.y, color: f.color, leftAt: now })
      this.known.delete(id)
    }
    for (const [id, f] of game.fingers) this.known.set(id, { ...f })
    this.departing = this.departing.filter((d) => now - d.leftAt < departMs)
    this.lastPhase = game.phase
  }

  protected ring(x: number, y: number, r: number, color: string, alpha: number, width = 6): void {
    if (r <= 0 || alpha <= 0) return
    const { ctx } = this
    ctx.save()
    ctx.globalAlpha *= alpha
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  protected disc(x: number, y: number, r: number, color: string, alpha: number): void {
    if (r <= 0) return
    const { ctx } = this
    ctx.fillStyle = withAlpha(color, alpha)
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  /** Countdown progress arc around a finger. */
  protected arc(x: number, y: number, r: number, progress: number, color: string, track = 'rgba(255,255,255,0.15)'): void {
    if (progress <= 0) return
    const { ctx } = this
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = 5
    ctx.strokeStyle = track
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = color
    ctx.beginPath()
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  /** Big outlined headline that shrinks to fit the screen width. */
  protected headline(text: string, x: number, y: number, size: number, fill: string, stroke: string, scale = 1): void {
    const { ctx } = this
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = titleFont(size)
    const fit = (this.w - 32) / ctx.measureText(text).width
    if (fit < 1) {
      size = Math.floor(size * fit)
      ctx.font = titleFont(size)
    }
    const half = ctx.measureText(text).width / 2 + 16
    ctx.translate(half * 2 < this.w ? clamp(x, half, this.w - half) : this.w / 2, y)
    ctx.scale(scale, scale)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 6
    ctx.strokeStyle = stroke
    ctx.strokeText(text, 0, 0)
    ctx.fillStyle = fill
    ctx.fillText(text, 0, 0)
    ctx.restore()
  }
}

/** Where elimination i lands, in the same clock as `now`. */
export function eliminationTime(game: Game, index: number): number {
  const r = game.result!
  return r.chosenAt + r.eliminationTimes[index]
}

export function titleFont(size: number): string {
  return `900 ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`
}

/** Small deterministic PRNG so per-round effects stay put from frame to frame. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 2 ** 32
  }
}
