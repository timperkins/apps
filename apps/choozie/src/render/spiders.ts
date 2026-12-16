import { FADE_OUT_MS, type Finger, type Game } from '../game/machine'
import { BaseRenderer, eliminationTime, seeded, titleFont } from './base'
import { clamp, easeOutBack, easeOutCubic, easeOutElastic, mixColor, withAlpha } from './easing'
import { drawSpider, makeSpider, stepSpider, type Spider } from './spider'

/** How long the spider gets to run at its first victim once the round is decided. */
export const SPIDER_LEAD_MS = 900
/** How long it thrashes on a victim before letting go. */
const ATTACK_MS = 650
const APPEAR_MS = 350
const DEPART_MS = 220
const WRAP_MS = 900
const DEAD = '#7d7889'
const EERIE = '#7dff7a'
const INK = '#1b1424'

/** What gets said over each loser as the spider gets them. */
export const SPIDER_LOSER_LINES = [
  'Ouch!',
  'Yummy!',
  'Chomp!',
  'Gotcha!',
  'Snack time!',
  'Crunchy!',
  'Nom nom nom',
  'Delicious!',
  'Ow ow ow!',
  'Tasty!',
  'Lunch is served',
  'Bon appétit!',
]

/** Rich ring colors that stand out against the pale, misty backdrop. */
export const SPIDER_COLORS = [
  '#1faa4a', // venom green
  '#7a3cff', // nightshade
  '#e0263a', // blood red
  '#1677d9', // deep sky
  '#e88a00', // amber
  '#d8338f', // orchid
  '#00968a', // teal
  '#f05a14', // ember
  '#5e8f12', // moss
  '#3b2a5c', // plum
] as const

const spiderColor = (i: number) => SPIDER_COLORS[i % SPIDER_COLORS.length]

interface Strike {
  fingerId: number
  at: number
  line: string
  splats: { a: number; d: number; r: number }[]
}

interface Silk {
  rot: number
  rx: number
  ry: number
}

/**
 * A pale, misty, cobwebbed attic with one big hairy spider. It stalks the fingers while
 * everyone waits, then runs down the losers one at a time and savages each one.
 */
export class SpidersRenderer extends BaseRenderer {
  private backdrop: HTMLCanvasElement | null = null
  private dpr = 1
  private spider: Spider | null = null
  private strikes: Strike[] = []
  private strikeRound = -1
  private silk = new Map<number, Silk[]>()
  private stalkUntil = 0
  private readonly rand = seeded(12345)

  protected override onResize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3)
    this.backdrop = null
    if (!this.spider) this.spider = makeSpider(this.w * 0.3, this.h * 0.3, this.spiderSize, 7)
    else this.spider.size = this.spiderSize
  }

  private get spiderSize(): number {
    return clamp(Math.min(this.w, this.h) * 0.2, 60, 110)
  }

  draw(game: Game, now: number): void {
    const dt = this.frameDt(now)
    const { ctx } = this
    this.trackDepartures(game, now, DEPART_MS)
    if (game.result && this.strikeRound !== game.round) this.planStrikes(game)

    // Each bite rattles the screen.
    let shake = 0
    if (game.result && !this.reducedMotion) {
      for (const st of this.strikes) {
        const t = now - st.at
        if (t >= 0 && t < 450) shake += Math.sin(t / 15) * 12 * (1 - t / 450)
      }
    }
    ctx.save()
    ctx.translate(shake, shake * 0.5)
    this.drawBackdrop(now)

    const fade = game.phase === 'fading' ? 1 - clamp((now - game.fadeStart) / FADE_OUT_MS, 0, 1) : 1
    ctx.save()
    ctx.globalAlpha = fade
    if (game.result) this.drawResult(game, now)
    else this.drawPlaying(game, now)
    ctx.restore()

    if (game.result && now >= game.result.revealAt) this.drawReveal(game, now)

    this.moveSpider(game, now, dt)
    if (this.spider) drawSpider(ctx, this.spider, this.dpr)

    if (game.result) {
      ctx.save()
      ctx.globalAlpha = fade
      for (const st of this.strikes) this.drawLoserLine(game, st, now)
      ctx.restore()
    }
    ctx.restore()

    if (game.result) this.drawBiteFlash(now)
    if (game.phase === 'idle' && game.fingers.size === 0) this.drawZeroState(now)
  }

  /** Decide what the one spider is doing this frame, from the round's timeline. */
  private moveSpider(game: Game, now: number, dt: number): void {
    const s = this.spider
    if (!s) return
    const step = () => stepSpider(s, this.reducedMotion ? dt * 0.5 : dt, now, this.w, this.h, this.rand)
    const result = game.result

    if (!result) {
      if (s.mode === 'flee' || s.mode === 'feed' || s.mode === 'attack' || s.mode === 'hunt') {
        // A new round: creep back in from just off screen.
        const off = this.offscreenPoint(s.x, s.y)
        s.x = off.x
        s.y = off.y
        s.heading = Math.atan2(this.h / 2 - s.y, this.w / 2 - s.x)
        s.mode = 'wander'
      }
      s.bite = Math.max(0, s.bite - dt * 3)
      const fingers = [...game.fingers.values()]
      if (game.phase === 'counting' && fingers.length) {
        // Stalk: sidle up to one finger, linger, then pick another.
        if (s.mode !== 'stalk' || now >= this.stalkUntil) {
          const f = fingers[Math.floor(this.rand() * fingers.length)]
          const a = this.rand() * Math.PI * 2
          const d = this.radius + s.size * 1.1
          s.tx = clamp(f.x + Math.cos(a) * d, s.size, this.w - s.size)
          s.ty = clamp(f.y + Math.sin(a) * d, s.size, this.h - s.size)
          s.mode = 'stalk'
          this.stalkUntil = now + 700 + this.rand() * 700
        }
      } else if (s.mode === 'stalk') {
        s.mode = 'wander'
      }
      step()
      return
    }

    // Which strike are we on?
    let current = -1
    for (let i = 0; i < this.strikes.length; i++) if (now >= this.strikes[i].at) current = i
    const attacking = current >= 0 && now - this.strikes[current].at < ATTACK_MS
    const next = this.strikes[current + 1]

    if (attacking) {
      const f = game.fingers.get(this.strikes[current].fingerId)
      if (f) {
        s.mode = 'attack'
        s.tx = f.x
        s.ty = f.y
      }
      const t = now - this.strikes[current].at
      s.bite = t < 120 ? 1 : 0.55 + 0.45 * Math.abs(Math.sin(t / 45))
    } else if (next) {
      const f = game.fingers.get(next.fingerId)
      if (f) {
        s.mode = 'hunt'
        s.tx = f.x
        s.ty = f.y
        s.arriveAt = next.at
        // Fangs come out in the last stretch of the charge.
        s.bite = clamp(1 - (next.at - now) / 300, 0, 1) * 0.8
      }
    } else if (now < result.revealAt) {
      s.mode = 'feed'
      s.bite = Math.max(0, s.bite - dt * 2)
    } else {
      const winner = game.fingers.get(result.winnerId)
      if (s.mode !== 'flee' && winner) {
        s.mode = 'flee'
        s.tx = winner.x
        s.ty = winner.y
      }
      s.bite = Math.max(0, s.bite - dt * 3)
      if (s.x < -s.size * 3 || s.x > this.w + s.size * 3 || s.y < -s.size * 3 || s.y > this.h + s.size * 3) return
    }
    step()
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
    ctx.drawImage(this.backdrop, -20, -20, w + 40, h + 40)
    // Pale mist drifting along the bottom.
    const t = this.reducedMotion ? 0 : now / 1000
    for (let i = 0; i < 4; i++) {
      const x = (((i * 0.31 + t * 0.015 * (i % 2 ? 1 : -1)) % 1.4) + 1.4) % 1.4 * w - w * 0.2
      const y = h * (0.75 + 0.07 * i)
      const r = Math.max(w, h) * 0.4
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, 'rgba(255,255,255,0.16)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
  }

  /** Misty lavender-grey dusk, a soft glow, vignette and corner cobwebs; painted once per size. */
  private paintBackdrop(): HTMLCanvasElement {
    const { dpr } = this
    const w = this.w + 40
    const h = this.h + 40
    const c = document.createElement('canvas')
    c.width = Math.round(w * dpr)
    c.height = Math.round(h * dpr)
    const g = c.getContext('2d')!
    g.scale(dpr, dpr)
    const sky = g.createLinearGradient(0, 0, 0, h)
    sky.addColorStop(0, '#c9c2d8')
    sky.addColorStop(0.55, '#b3abc6')
    sky.addColorStop(1, '#948ba9')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    // Hazy light from the top corner.
    const lx = w * 0.78
    const ly = h * 0.08
    const glow = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.7)
    glow.addColorStop(0, 'rgba(255,253,240,0.55)')
    glow.addColorStop(1, 'rgba(255,253,240,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    // Vignette.
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.8)
    v.addColorStop(0, 'rgba(40,30,60,0)')
    v.addColorStop(1, 'rgba(40,30,60,0.35)')
    g.fillStyle = v
    g.fillRect(0, 0, w, h)
    // Cobwebs in three corners.
    const size = Math.min(w, h) * 0.42
    cobweb(g, 20, 20, 0, size, 1)
    cobweb(g, w - 20, 20, Math.PI / 2, size * 0.8, 2)
    cobweb(g, 20, h - 20, -Math.PI / 2, size * 0.65, 3)
    return c
  }

  private drawPlaying(game: Game, now: number): void {
    const r = this.radius
    for (const d of this.departing) {
      const k = clamp((now - d.leftAt) / DEPART_MS, 0, 1)
      this.ring(d.x, d.y, r * (1 - 0.5 * k), spiderColor(d.color), 1 - k)
    }
    const counting = game.phase === 'counting'
    const t = (now - game.countdownStart) / 1000
    for (const f of game.fingers.values()) {
      const color = spiderColor(f.color)
      const appear = easeOutBack(clamp((now - f.joinedAt) / APPEAR_MS, 0, 1))
      // An uneasy heartbeat that quickens while the spider circles. No countdown ring.
      const rate = 1 + Math.min(1.5, t * 0.6)
      const beat = counting && !this.reducedMotion ? Math.max(0, Math.sin(t * Math.PI * 2 * rate)) ** 8 * 0.1 : 0
      this.glowRing(f.x, f.y, r * appear * (1 + beat), color, 1)
    }
  }

  private drawResult(game: Game, now: number): void {
    const result = game.result!
    const r = this.radius
    const struck = new Map(this.strikes.map((st) => [st.fingerId, st]))
    for (const f of game.fingers.values()) {
      if (f.id === result.winnerId) continue
      const st = struck.get(f.id)
      const t = st ? now - st.at : -1
      const color = spiderColor(f.color)
      if (!st || t < 0) {
        // Waiting their turn: trembling.
        const tremble = this.reducedMotion ? 0 : Math.sin(now / 22 + f.id) * 1.5
        this.glowRing(f.x + tremble, f.y, r, color, 1)
        continue
      }
      const k = easeOutCubic(clamp((t - ATTACK_MS * 0.6) / WRAP_MS, 0, 1))
      const shade = mixColor(color, DEAD, k)
      this.glowRing(f.x, f.y, r * (1 - 0.2 * k), shade, 1 - 0.5 * k)
      this.splatter(f, st, t)
      this.wrap(f, r * (1 - 0.2 * k), k)
    }

    const winner = game.fingers.get(result.winnerId)
    if (winner && now < result.revealAt) {
      const tremble = this.reducedMotion ? 0 : Math.sin(now / 22 + winner.id) * 1.5
      this.glowRing(winner.x + tremble, winner.y, r, spiderColor(winner.color), 1)
    }
  }

  private planStrikes(game: Game): void {
    const result = game.result!
    const lines = [...SPIDER_LOSER_LINES].sort(() => Math.random() - 0.5)
    const rand = seeded(game.round * 131 + Math.floor(Math.random() * 1e6))
    this.strikes = result.eliminations.map((fingerId, i) => ({
      fingerId,
      at: eliminationTime(game, i),
      line: lines[i % lines.length],
      splats: Array.from({ length: 9 }, () => ({ a: rand() * Math.PI * 2, d: 0.3 + rand() * 1.1, r: 2 + rand() * 6 })),
    }))
    this.silk.clear()
    for (const id of result.eliminations) {
      this.silk.set(
        id,
        Array.from({ length: 16 }, () => ({ rot: rand() * Math.PI, rx: 0.8 + rand() * 0.35, ry: 0.25 + rand() * 0.75 })),
      )
    }
    this.strikeRound = game.round
  }

  /** Bite marks and spatter where the fangs went in. */
  private splatter(f: Finger, st: Strike, t: number): void {
    const { ctx } = this
    const r = this.radius
    const k = easeOutCubic(clamp(t / 200, 0, 1))
    ctx.save()
    ctx.fillStyle = 'rgba(150,10,25,0.85)'
    for (const sp of st.splats) {
      const d = r * sp.d * k
      ctx.beginPath()
      ctx.arc(f.x + Math.cos(sp.a) * d, f.y + Math.sin(sp.a) * d, sp.r * k, 0, Math.PI * 2)
      ctx.fill()
    }
    // Two puncture wounds.
    ctx.fillStyle = '#5a0710'
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.ellipse(f.x + side * r * 0.22, f.y - r * 0.1, 4 * k, 6 * k, side * 0.3, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  /** A brief red flash on every bite. */
  private drawBiteFlash(now: number): void {
    if (this.reducedMotion) return
    let flash = 0
    for (const st of this.strikes) {
      const t = now - st.at
      if (t >= 0 && t < 260) flash = Math.max(flash, 1 - t / 260)
    }
    if (flash <= 0) return
    this.ctx.fillStyle = `rgba(200,20,40,${0.28 * flash})`
    this.ctx.fillRect(0, 0, this.w, this.h)
  }

  /** The loser's line pops in once the spider has them, and stays. */
  private drawLoserLine(game: Game, st: Strike, now: number): void {
    const f = game.fingers.get(st.fingerId)
    const t = now - st.at
    if (!f || t < 150) return
    const r = this.radius
    const pop = this.reducedMotion ? 1 : easeOutBack(clamp((t - 150) / 380, 0, 1))
    const bob = this.reducedMotion ? 0 : Math.sin(now / 300 + f.id) * 3
    const above = f.y - r - 80 > 0
    const y = above ? f.y - r - 44 + bob : f.y + r + 48 + bob
    this.headline(st.line, f.x, y, 32, '#ffffff', '#8a0d1d', pop)
  }

  /** Silk wrapped round and round a caught finger. */
  private wrap(f: Finger, r: number, k: number): void {
    const strands = this.silk.get(f.id)
    if (!strands || k <= 0) return
    const { ctx } = this
    const n = Math.ceil(strands.length * k)
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'
    ctx.lineWidth = 1.6
    ctx.fillStyle = `rgba(245,245,250,${0.45 * k})`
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
    light.addColorStop(0, withAlpha(EERIE, 0.35 + 0.08 * pulse))
    light.addColorStop(1, withAlpha(EERIE, 0))
    ctx.fillStyle = light
    ctx.fillRect(0, 0, this.w, this.h)

    const grow = this.reducedMotion ? easeOutCubic(clamp(t / 500, 0, 1)) : easeOutElastic(clamp(t / 1000, 0, 1))
    const wr = r * (1 + 0.5 * grow)
    const color = mixColor(spiderColor(winner.color), '#1faa4a', 0.4)
    this.glowRing(winner.x, winner.y, wr, color, 1, 9)
    // A web halo spins slowly around them.
    ctx.save()
    ctx.translate(winner.x, winner.y)
    ctx.rotate(t / 3000)
    ctx.strokeStyle = withAlpha(INK, 0.55 * clamp(t / 500, 0, 1))
    ctx.lineWidth = 1.3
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

    // Lightning: two quick flashes.
    if (!this.reducedMotion) {
      const flash = Math.max(0, 1 - t / 180) * 0.6 + Math.max(0, 1 - Math.abs(t - 380) / 90) * 0.4
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flash})`
        ctx.fillRect(0, 0, this.w, this.h)
      }
    }
    ctx.restore()
  }

  private glowRing(x: number, y: number, r: number, color: string, alpha: number, width = 6): void {
    const { ctx } = this
    this.disc(x, y, r, color, 0.18 * alpha)
    ctx.save()
    ctx.shadowColor = color
    ctx.shadowBlur = 14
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
    ctx.fillStyle = `rgba(36,26,52,${flicker})`
    ctx.fillText('Choozie', cx, cy)
    // Slime drips from the letters.
    ctx.shadowBlur = 8
    ctx.fillStyle = `rgba(40,150,50,${0.9 * flicker})`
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
  g.strokeStyle = 'rgba(50,40,70,0.28)'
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
