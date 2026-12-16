import { FADE_OUT_MS, type Finger, type Game } from '../game/machine'
import { BaseRenderer, eliminationTime, seeded, titleFont } from './base'
import { clamp, easeOutBack, easeOutCubic, easeOutElastic, mixColor, withAlpha } from './easing'
import { drawSpider, makeSpider, stepSpider, type Spider } from './spider'

/** How long a hunter takes to run in from the edge before it strikes. */
export const SPIDER_APPROACH_MS = 1100
const APPEAR_MS = 350
const DEPART_MS = 220
const WRAP_MS = 700
const DEAD = '#5d5a66'
const EERIE = '#9dff9a'

/** Pale, ghostly ring colors for this theme. */
export const SPIDER_COLORS = [
  '#b8ffb0', // ectoplasm
  '#e2d4ff', // ghost lilac
  '#ff9e9e', // blood moon
  '#a8e6ff', // will-o'-wisp
  '#fff1a8', // candle
  '#ffb8ec', // phantom pink
  '#c4ffef', // mist
  '#ffcf9e', // pumpkin
  '#d9ffa3', // slime
  '#f2f2f2', // bone
] as const

const spiderColor = (i: number) => SPIDER_COLORS[i % SPIDER_COLORS.length]

interface Hunter {
  fingerId: number
  spawnAt: number
  strikeAt: number
  spider: Spider | null
}

interface Silk {
  rot: number
  rx: number
  ry: number
}

/** Dark, cobwebbed and moonlit. Hairy spiders roam and run in to wrap up the losers. */
export class SpidersRenderer extends BaseRenderer {
  private backdrop: HTMLCanvasElement | null = null
  private dpr = 1
  private wanderers: Spider[] = []
  private hunters: Hunter[] = []
  private huntRound = -1
  private silk = new Map<number, Silk[]>()
  private readonly rand = seeded(12345)

  protected override onResize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3)
    this.backdrop = null
    if (this.wanderers.length === 0) {
      const size = this.spiderSize
      this.wanderers = [0, 1, 2].map((i) =>
        makeSpider(this.w * (0.2 + 0.3 * i), this.h * (0.25 + 0.25 * ((i * 2) % 3)), size * (0.85 + 0.15 * i), i + 1),
      )
    }
  }

  private get spiderSize(): number {
    return this.radius * 0.75
  }

  draw(game: Game, now: number): void {
    const dt = this.frameDt(now)
    const { ctx } = this
    this.trackDepartures(game, now, DEPART_MS)
    this.drawBackdrop(now)

    const fade = game.phase === 'fading' ? 1 - clamp((now - game.fadeStart) / FADE_OUT_MS, 0, 1) : 1
    ctx.save()
    ctx.globalAlpha = fade
    if (game.result) this.drawResult(game, now, dt)
    else this.drawPlaying(game, now)
    ctx.restore()

    this.moveWanderers(game, now, dt)
    for (const s of this.wanderers) drawSpider(ctx, s, this.dpr)

    if (game.result && now >= game.result.revealAt) this.drawReveal(game, now)
    if (game.phase === 'idle' && game.fingers.size === 0) this.drawZeroState(now)
  }

  private moveWanderers(game: Game, now: number, dt: number): void {
    const result = game.result
    const winner = result && now >= result.revealAt ? game.fingers.get(result.winnerId) : undefined
    for (const s of this.wanderers) {
      if (winner && s.mode !== 'flee') {
        s.mode = 'flee'
        s.tx = winner.x
        s.ty = winner.y
      } else if (!winner && s.mode === 'flee') {
        // Next round: creep back in from just off screen.
        s.mode = 'wander'
        const off = this.offscreenPoint(s.x, s.y)
        s.x = off.x
        s.y = off.y
      }
      if (s.mode === 'flee' && (s.x < -80 || s.x > this.w + 80 || s.y < -80 || s.y > this.h + 80)) continue
      stepSpider(s, this.reducedMotion ? dt * 0.4 : dt, now, this.w, this.h, this.rand)
    }
  }

  /** The point just past the screen edge closest to (x, y), seen from the center. */
  private offscreenPoint(x: number, y: number): { x: number; y: number } {
    const cx = this.w / 2
    const cy = this.h / 2
    let dx = x - cx
    let dy = y - cy
    if (Math.hypot(dx, dy) < 1) dx = 1
    const len = Math.hypot(dx, dy)
    dx /= len
    dy /= len
    const tx = dx ? (dx > 0 ? this.w - cx : -cx) / dx : Infinity
    const ty = dy ? (dy > 0 ? this.h - cy : -cy) / dy : Infinity
    const t = Math.min(tx, ty) + this.spiderSize * 2.5
    return { x: cx + dx * t, y: cy + dy * t }
  }

  private drawBackdrop(now: number): void {
    const { ctx, w, h } = this
    if (!this.backdrop) this.backdrop = this.paintBackdrop()
    ctx.drawImage(this.backdrop, 0, 0, w, h)
    // Low mist drifting along the bottom.
    const t = this.reducedMotion ? 0 : now / 1000
    for (let i = 0; i < 4; i++) {
      const x = (((i * 0.31 + t * 0.015 * (i % 2 ? 1 : -1)) % 1.4) + 1.4) % 1.4 * w - w * 0.2
      const y = h * (0.75 + 0.07 * i)
      const r = Math.max(w, h) * 0.4
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(150,140,190,0.07)')
      g.addColorStop(1, 'rgba(150,140,190,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
  }

  /** Sky, moon, vignette and corner cobwebs; static, so painted once per size. */
  private paintBackdrop(): HTMLCanvasElement {
    const { w, h, dpr } = this
    const c = document.createElement('canvas')
    c.width = Math.round(w * dpr)
    c.height = Math.round(h * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#0d0b18')
    sky.addColorStop(0.6, '#140f1f')
    sky.addColorStop(1, '#07060b')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    // Moon.
    const mx = w * 0.74
    const my = h * 0.13
    const mr = Math.min(w, h) * 0.09
    const glow = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4)
    glow.addColorStop(0, 'rgba(220,230,255,0.25)')
    glow.addColorStop(1, 'rgba(220,230,255,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    const moon = g.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 0, mx, my, mr)
    moon.addColorStop(0, '#f4f1e6')
    moon.addColorStop(1, '#bdb8a6')
    g.fillStyle = moon
    g.beginPath()
    g.arc(mx, my, mr, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(120,115,100,0.35)'
    for (const [ox, oy, rr] of [[-0.3, 0.1, 0.2], [0.25, -0.25, 0.14], [0.2, 0.35, 0.11]]) {
      g.beginPath()
      g.arc(mx + ox * mr, my + oy * mr, rr * mr, 0, Math.PI * 2)
      g.fill()
    }
    // Vignette.
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75)
    v.addColorStop(0, 'rgba(0,0,0,0)')
    v.addColorStop(1, 'rgba(0,0,0,0.7)')
    g.fillStyle = v
    g.fillRect(0, 0, w, h)
    // Cobwebs in three corners.
    const size = Math.min(w, h) * 0.42
    cobweb(g, 0, 0, 0, size, 1)
    cobweb(g, w, 0, Math.PI / 2, size * 0.8, 2)
    cobweb(g, 0, h, -Math.PI / 2, size * 0.65, 3)
    return c
  }

  private drawPlaying(game: Game, now: number): void {
    const r = this.radius
    for (const d of this.departing) {
      const k = clamp((now - d.leftAt) / DEPART_MS, 0, 1)
      this.ring(d.x, d.y, r * (1 - 0.5 * k), spiderColor(d.color), 1 - k)
    }
    const counting = game.phase === 'counting'
    const progress = game.progress(now)
    const t = (now - game.countdownStart) / 1000
    for (const f of game.fingers.values()) {
      const color = spiderColor(f.color)
      const appear = easeOutBack(clamp((now - f.joinedAt) / APPEAR_MS, 0, 1))
      // A slow, uneasy heartbeat.
      const beat = counting && !this.reducedMotion ? Math.max(0, Math.sin(t * Math.PI * 2)) ** 8 * 0.08 : 0
      this.glowRing(f.x, f.y, r * appear * (1 + beat), color, 1)
      if (counting) this.arc(f.x, f.y, r + 15, progress, color, 'rgba(255,255,255,0.08)')
    }
  }

  private drawResult(game: Game, now: number, dt: number): void {
    const result = game.result!
    const r = this.radius
    if (this.huntRound !== game.round) this.planHunt(game)

    const strikeAt = new Map(this.hunters.map((hu) => [hu.fingerId, hu.strikeAt]))
    for (const f of game.fingers.values()) {
      if (f.id === result.winnerId) continue
      const t = now - (strikeAt.get(f.id) ?? Infinity)
      const color = spiderColor(f.color)
      if (t < 0) {
        this.glowRing(f.x, f.y, r, color, 1)
        continue
      }
      const k = easeOutCubic(clamp(t / WRAP_MS, 0, 1))
      const shade = mixColor(color, DEAD, k)
      this.glowRing(f.x, f.y, r * (1 - 0.2 * k), shade, 1 - 0.6 * k)
      this.wrap(f, r * (1 - 0.2 * k), k)
    }

    const winner = game.fingers.get(result.winnerId)
    if (winner && now < result.revealAt) this.glowRing(winner.x, winner.y, r, spiderColor(winner.color), 1)

    // Hunters run in from the edge and land on their target right on cue.
    for (const hu of this.hunters) {
      const f = game.fingers.get(hu.fingerId)
      if (!f || now < hu.spawnAt) continue
      if (!hu.spider) {
        const start = this.offscreenPoint(f.x, f.y)
        hu.spider = makeSpider(start.x, start.y, this.spiderSize * 1.15, hu.fingerId + game.round * 3)
        hu.spider.heading = Math.atan2(f.y - start.y, f.x - start.x)
        hu.spider.mode = 'hunt'
        hu.spider.arriveAt = hu.strikeAt
      }
      const s = hu.spider
      if (s.mode === 'hunt') {
        s.tx = f.x
        s.ty = f.y
      }
      stepSpider(s, dt, now, this.w, this.h, this.rand)
      drawSpider(this.ctx, s, this.dpr)
    }
  }

  private planHunt(game: Game): void {
    const result = game.result!
    this.hunters = result.eliminations.map((fingerId, i) => {
      const strikeAt = eliminationTime(game, i)
      return { fingerId, strikeAt, spawnAt: strikeAt - SPIDER_APPROACH_MS, spider: null }
    })
    const rand = seeded(game.round * 131 + 9)
    this.silk.clear()
    for (const id of result.eliminations) {
      this.silk.set(
        id,
        Array.from({ length: 14 }, () => ({ rot: rand() * Math.PI, rx: 0.8 + rand() * 0.35, ry: 0.25 + rand() * 0.75 })),
      )
    }
    this.huntRound = game.round
  }

  /** Silk wrapped round and round a caught finger. */
  private wrap(f: Finger, r: number, k: number): void {
    const strands = this.silk.get(f.id)
    if (!strands) return
    const { ctx } = this
    const n = Math.ceil(strands.length * k)
    ctx.save()
    ctx.strokeStyle = 'rgba(235,235,245,0.75)'
    ctx.lineWidth = 1.4
    ctx.fillStyle = `rgba(220,220,235,${0.28 * k})`
    ctx.beginPath()
    ctx.arc(f.x, f.y, r * 0.95, 0, Math.PI * 2)
    ctx.fill()
    for (let i = 0; i < n; i++) {
      const s = strands[i]
      ctx.beginPath()
      ctx.ellipse(f.x, f.y, r * s.rx, r * s.ry, s.rot, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  }

  private drawReveal(game: Game, now: number): void {
    const result = game.result!
    const winner = game.fingers.get(result.winnerId)
    if (!winner) return
    const { ctx } = this
    const t = now - result.revealAt
    const r = this.radius
    const fade = game.phase === 'fading' ? 1 - clamp((now - game.fadeStart) / FADE_OUT_MS, 0, 1) : 1
    ctx.save()
    ctx.globalAlpha = fade

    // Eerie green light pools around the survivor.
    const pulse = 0.5 + 0.5 * Math.sin(t / 300)
    const far = Math.max(this.w, this.h) * 0.6
    const light = ctx.createRadialGradient(winner.x, winner.y, 0, winner.x, winner.y, far)
    light.addColorStop(0, withAlpha(EERIE, 0.28 + 0.08 * pulse))
    light.addColorStop(1, withAlpha(EERIE, 0))
    ctx.fillStyle = light
    ctx.fillRect(0, 0, this.w, this.h)

    const grow = this.reducedMotion ? easeOutCubic(clamp(t / 500, 0, 1)) : easeOutElastic(clamp(t / 1000, 0, 1))
    const wr = r * (1 + 0.5 * grow)
    const color = mixColor(spiderColor(winner.color), EERIE, 0.5)
    this.glowRing(winner.x, winner.y, wr, color, 1, 9)
    // A web halo spins slowly around them.
    ctx.save()
    ctx.translate(winner.x, winner.y)
    ctx.rotate(t / 3000)
    ctx.strokeStyle = `rgba(230,240,230,${0.6 * clamp(t / 500, 0, 1)})`
    ctx.lineWidth = 1.2
    const spokes = 12
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * (wr + 8), Math.sin(a) * (wr + 8))
      ctx.lineTo(Math.cos(a) * (wr + 40), Math.sin(a) * (wr + 40))
      ctx.stroke()
    }
    for (const rr of [wr + 18, wr + 30]) {
      ctx.beginPath()
      for (let i = 0; i <= spokes; i++) {
        const a = (i / spokes) * Math.PI * 2
        const sag = i % 2 ? 0.94 : 1
        const px = Math.cos(a) * rr * sag
        const py = Math.sin(a) * rr * sag
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    ctx.restore()

    // A big spider drops down on a thread and dangles over the winner.
    const drop = this.reducedMotion ? 1 : easeOutBack(clamp((t - 200) / 900, 0, 1))
    const hangY = Math.max(this.spiderSize * 2, winner.y - wr - 70)
    const sy = -this.spiderSize * 3 + (hangY + this.spiderSize * 3) * drop
    const sway = this.reducedMotion ? 0 : Math.sin(t / 500) * 10
    const sx = winner.x + sway
    ctx.strokeStyle = 'rgba(235,235,245,0.8)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.moveTo(winner.x, 0)
    ctx.lineTo(sx, sy - this.spiderSize * 0.3)
    ctx.stroke()
    const dangler = makeSpider(sx, sy, this.spiderSize * 1.3, 77)
    dangler.heading = -Math.PI / 2 + sway * 0.01
    dangler.gait = this.reducedMotion ? 0 : t / 140
    drawSpider(ctx, dangler, this.dpr)

    const pop = easeOutBack(clamp((t - 400) / 450, 0, 1))
    if (pop > 0) {
      const below = winner.y + wr + 120 < this.h
      const bob = this.reducedMotion ? 0 : Math.sin(t / 300) * 4
      const y = below ? winner.y + wr + 60 + bob : winner.y - wr - 110
      ctx.save()
      ctx.shadowColor = EERIE
      ctx.shadowBlur = 18
      this.headline('The spiders spared you', winner.x, y, 30, '#efffee', '#0b0a12', pop)
      ctx.restore()
    }

    // Lightning: two quick flashes.
    if (!this.reducedMotion) {
      const flash = Math.max(0, 1 - t / 180) * 0.7 + Math.max(0, 1 - Math.abs(t - 380) / 90) * 0.45
      if (flash > 0) {
        ctx.fillStyle = `rgba(230,235,255,${flash})`
        ctx.fillRect(0, 0, this.w, this.h)
      }
    }
    ctx.restore()
  }

  private glowRing(x: number, y: number, r: number, color: string, alpha: number, width = 6): void {
    const { ctx } = this
    this.disc(x, y, r, color, 0.1 * alpha)
    ctx.save()
    ctx.shadowColor = color
    ctx.shadowBlur = 16
    this.ring(x, y, r, color, alpha, width)
    ctx.restore()
  }

  private drawZeroState(now: number): void {
    const { ctx } = this
    const cx = this.w / 2
    const cy = this.h / 2
    const flicker = this.reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(now / 90) * Math.sin(now / 370)
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let size = 64
    ctx.font = titleFont(size)
    let width = ctx.measureText('Choozie').width
    const fit = (this.w - 48) / width
    if (fit < 1) {
      size = Math.floor(size * fit)
      ctx.font = titleFont(size)
      width = ctx.measureText('Choozie').width
    }
    ctx.shadowColor = EERIE
    ctx.shadowBlur = 26 * flicker
    ctx.fillStyle = `rgba(236,255,232,${flicker})`
    ctx.fillText('Choozie', cx, cy)
    // Slime drips from the letters.
    ctx.shadowBlur = 8
    ctx.fillStyle = `rgba(190,255,180,${0.85 * flicker})`
    const drips = [0.08, 0.27, 0.46, 0.63, 0.88]
    drips.forEach((d, i) => {
      const x = cx - width / 2 + d * width
      const len = (size * 0.25) * (0.6 + 0.4 * ((Math.sin(now / 1400 + i * 2.1) + 1) / 2))
      const y0 = cy + size * 0.32
      ctx.beginPath()
      ctx.roundRect(x - 2.5, y0 - 2, 5, len, 2.5)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(x, y0 + len, 4, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.restore()
  }
}

/** A corner web: spokes fanning out with sagging threads between them. */
function cobweb(g: CanvasRenderingContext2D, x: number, y: number, rot: number, size: number, seed: number): void {
  const rand = seeded(seed * 97 + 3)
  g.save()
  g.translate(x, y)
  g.rotate(rot)
  g.strokeStyle = 'rgba(210,210,225,0.22)'
  g.lineWidth = 1
  const spokes = 7
  const angles = Array.from({ length: spokes }, (_, i) => (i / (spokes - 1)) * (Math.PI / 2) + (rand() - 0.5) * 0.08)
  const lens = angles.map(() => size * (0.8 + rand() * 0.3))
  for (let i = 0; i < spokes; i++) {
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(Math.cos(angles[i]) * lens[i], Math.sin(angles[i]) * lens[i])
    g.stroke()
  }
  for (let ring = 1; ring <= 7; ring++) {
    const k = ring / 7.5
    g.beginPath()
    for (let i = 0; i < spokes - 1; i++) {
      const a0 = angles[i]
      const a1 = angles[i + 1]
      const r0 = lens[i] * k
      const r1 = lens[i + 1] * k
      const x0 = Math.cos(a0) * r0
      const y0 = Math.sin(a0) * r0
      const x1 = Math.cos(a1) * r1
      const y1 = Math.sin(a1) * r1
      // Sag toward the corner.
      const mx = (x0 + x1) / 2 * 0.9
      const my = (y0 + y1) / 2 * 0.9
      if (i === 0) g.moveTo(x0, y0)
      g.quadraticCurveTo(mx, my, x1, y1)
    }
    g.stroke()
  }
  g.restore()
}
