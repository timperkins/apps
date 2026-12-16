import { FADE_OUT_MS, type Finger, type Game } from '../game/machine'
import { BaseRenderer, eliminationTime, seeded, titleFont } from './base'
import { STINGER_REACH, drawBee, makeBee, stepBee, type Bee } from './bee'
import { clamp, easeOutBack, easeOutCubic, easeOutElastic, mixColor, withAlpha } from './easing'

/** How long the bee gets to dive at its first victim once the round is decided. */
export const BEE_LEAD_MS = 900
/** How long the stinger stays in before the bee pulls out. */
const ATTACK_MS = 600
const APPEAR_MS = 350
const DEPART_MS = 220
const SWELL_MS = 900
const STUNG = '#c2405a'
const HONEY = '#f2a516'

/** What gets said over each loser as the bee gets them. */
export const BEE_LOSER_LINES = [
  'Ouch!',
  'Bzzt!',
  'Yowch!',
  'Stung!',
  'Ow ow ow!',
  'Owie!',
  'That stings!',
  'Buzz off!',
  'Bzzz-OUCH!',
  'Not the bees!',
  'Eep!',
  'Zing!',
]

/** Rich ring colors that stand out on the pale, sunny meadow. */
export const BEE_COLORS = [
  '#7a3cff', // violet
  '#e0263a', // poppy red
  '#1677d9', // cornflower
  '#13a05a', // leaf green
  '#d8338f', // fuchsia
  '#00968a', // teal
  '#f05a14', // marigold
  '#3b2a5c', // plum
  '#b4247a', // clover
  '#0b6e99', // forget-me-not
] as const

const beeColor = (i: number) => BEE_COLORS[i % BEE_COLORS.length]

interface Strike {
  fingerId: number
  at: number
  line: string
  /** Direction the bee dived in from; set when it starts the dive. */
  dir: number | null
  /** Which way the stinger got left in. */
  tilt: number
}

/**
 * A sunny, pale meadow with one big fuzzy honeybee. It hovers between the fingers while
 * everyone waits, then dive-bombs the losers one at a time and stings each one.
 */
export class BeesRenderer extends BaseRenderer {
  private backdrop: HTMLCanvasElement | null = null
  private dpr = 1
  private bee: Bee | null = null
  private strikes: Strike[] = []
  private strikeRound = -1
  private stalkUntil = 0
  private readonly rand = seeded(4242)

  protected override onResize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 3)
    this.backdrop = null
    if (!this.bee) this.bee = makeBee(this.w * 0.3, this.h * 0.3, this.beeSize, 3)
    else this.bee.size = this.beeSize
  }

  private get beeSize(): number {
    return clamp(Math.min(this.w, this.h) * 0.22, 64, 120)
  }

  draw(game: Game, now: number): void {
    const dt = this.frameDt(now)
    const { ctx } = this
    this.trackDepartures(game, now, DEPART_MS)
    if (game.result && this.strikeRound !== game.round) this.planStrikes(game)

    // Each sting jolts the screen.
    let shake = 0
    if (game.result && !this.reducedMotion) {
      for (const st of this.strikes) {
        const t = now - st.at
        if (t >= 0 && t < 400) shake += Math.sin(t / 12) * 11 * (1 - t / 400)
      }
    }
    ctx.save()
    ctx.translate(shake, -shake * 0.4)
    this.drawBackdrop(now)

    const fade = game.phase === 'fading' ? 1 - clamp((now - game.fadeStart) / FADE_OUT_MS, 0, 1) : 1
    ctx.save()
    ctx.globalAlpha = fade
    if (game.result) this.drawResult(game, now)
    else this.drawPlaying(game, now)
    ctx.restore()

    if (game.result && now >= game.result.revealAt) this.drawReveal(game, now)

    this.moveBee(game, now, dt)
    if (this.bee) drawBee(ctx, this.bee, this.dpr, now)

    if (game.result) {
      ctx.save()
      ctx.globalAlpha = fade
      for (const st of this.strikes) this.drawLoserLine(game, st, now)
      ctx.restore()
    }
    ctx.restore()

    if (game.result) this.drawStingFlash(now)
    if (game.phase === 'idle' && game.fingers.size === 0) this.drawZeroState(now)
  }

  /** Decide what the bee is doing this frame, from the round's timeline. */
  private moveBee(game: Game, now: number, dt: number): void {
    const b = this.bee
    if (!b) return
    const step = () => stepBee(b, this.reducedMotion ? dt * 0.5 : dt, now, this.w, this.h, this.rand)
    const result = game.result

    if (!result) {
      if (b.mode === 'flee' || b.mode === 'feed' || b.mode === 'attack' || b.mode === 'hunt') {
        // A new round: buzz back in from just off screen.
        const off = this.offscreenPoint(b.x, b.y)
        b.x = off.x
        b.y = off.y
        b.heading = Math.atan2(this.h / 2 - b.y, this.w / 2 - b.x)
        b.mode = 'wander'
      }
      b.sting = Math.max(0, b.sting - dt * 3)
      const fingers = [...game.fingers.values()]
      if (game.phase === 'counting' && fingers.length) {
        // Hover by one finger, then dart to another.
        if (b.mode !== 'stalk' || now >= this.stalkUntil) {
          const f = fingers[Math.floor(this.rand() * fingers.length)]
          const a = this.rand() * Math.PI * 2
          const d = this.radius + b.size * 0.9
          b.tx = clamp(f.x + Math.cos(a) * d, b.size, this.w - b.size)
          b.ty = clamp(f.y + Math.sin(a) * d, b.size, this.h - b.size)
          b.mode = 'stalk'
          this.stalkUntil = now + 500 + this.rand() * 700
        }
      } else if (b.mode === 'stalk') {
        b.mode = 'wander'
      }
      step()
      return
    }

    let current = -1
    for (let i = 0; i < this.strikes.length; i++) if (now >= this.strikes[i].at) current = i
    const attacking = current >= 0 && now - this.strikes[current].at < ATTACK_MS
    const next = this.strikes[current + 1]

    if (attacking) {
      const st = this.strikes[current]
      const f = game.fingers.get(st.fingerId)
      if (f) {
        const dir = st.dir ?? b.heading
        b.mode = 'attack'
        b.heading = dir
        // Sit just past the finger so the stinger (at the tail) is in it.
        const t = now - st.at
        const jab = t < 90 ? 1 - t / 90 : 0.15 * Math.abs(Math.sin(t / 50))
        const reach = b.size * (STINGER_REACH + 0.18 * jab)
        b.tx = f.x + Math.cos(dir) * reach
        b.ty = f.y + Math.sin(dir) * reach
        b.sting = 1
      }
    } else if (next) {
      const f = game.fingers.get(next.fingerId)
      if (f) {
        if (next.dir === null) next.dir = Math.atan2(f.y - b.y, f.x - b.x)
        b.mode = 'hunt'
        // Overshoot the finger by a body length so the tail lands on it.
        b.tx = f.x + Math.cos(next.dir) * b.size * STINGER_REACH
        b.ty = f.y + Math.sin(next.dir) * b.size * STINGER_REACH
        b.arriveAt = next.at
        b.sting = clamp(1 - (next.at - now) / 300, 0, 1) * 0.8
      }
    } else if (now < result.revealAt) {
      b.mode = 'feed'
      b.sting = Math.max(0, b.sting - dt * 2)
    } else {
      const winner = game.fingers.get(result.winnerId)
      if (b.mode !== 'flee' && winner) {
        b.mode = 'flee'
        b.tx = winner.x
        b.ty = winner.y
      }
      b.sting = Math.max(0, b.sting - dt * 3)
      if (b.x < -b.size * 3 || b.x > this.w + b.size * 3 || b.y < -b.size * 3 || b.y > this.h + b.size * 3) return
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
    const t = Math.min(tx, ty) + this.beeSize * 2.5
    return { x: cx + dx * t, y: cy + dy * t }
  }

  private drawBackdrop(now: number): void {
    const { ctx, w, h } = this
    if (!this.backdrop) this.backdrop = this.paintBackdrop()
    ctx.drawImage(this.backdrop, -20, -20, w + 40, h + 40)
    // Specks of pollen drifting in the sunlight.
    if (this.reducedMotion) return
    const t = now / 1000
    ctx.fillStyle = 'rgba(255,236,150,0.7)'
    for (let i = 0; i < 18; i++) {
      const x = ((((i * 0.137 + t * 0.012 * (1 + (i % 3))) % 1) + 1) % 1) * w
      const y = ((((i * 0.291 - t * 0.008 * (1 + (i % 2))) % 1) + 1) % 1) * h + Math.sin(t + i) * 8
      ctx.beginPath()
      ctx.arc(x, y, 1.2 + (i % 3) * 0.7, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  /** Pale sunny sky over a meadow, faint honeycomb, wildflowers round the edges; painted once per size. */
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
    sky.addColorStop(0, '#fff6d6')
    sky.addColorStop(0.55, '#f7e6a6')
    sky.addColorStop(1, '#d9e39a')
    g.fillStyle = sky
    g.fillRect(0, 0, w, h)
    // Warm sun in the top corner.
    const lx = w * 0.82
    const ly = h * 0.06
    const glow = g.createRadialGradient(lx, ly, 0, lx, ly, Math.max(w, h) * 0.7)
    glow.addColorStop(0, 'rgba(255,255,240,0.85)')
    glow.addColorStop(1, 'rgba(255,255,240,0)')
    g.fillStyle = glow
    g.fillRect(0, 0, w, h)
    // Faint honeycomb across the whole sky.
    const hr = Math.max(22, Math.min(w, h) * 0.06)
    g.strokeStyle = 'rgba(190,130,20,0.12)'
    g.lineWidth = 1.5
    const dx = hr * Math.sqrt(3)
    for (let row = -1; row * hr * 1.5 < h + hr; row++) {
      for (let col = -1; col * dx < w + dx; col++) {
        const cx = col * dx + (row % 2 ? dx / 2 : 0)
        const cy = row * hr * 1.5
        g.beginPath()
        for (let k = 0; k < 6; k++) {
          const a = Math.PI / 6 + (k * Math.PI) / 3
          const px = cx + Math.cos(a) * hr
          const py = cy + Math.sin(a) * hr
          if (k === 0) g.moveTo(px, py)
          else g.lineTo(px, py)
        }
        g.closePath()
        g.stroke()
      }
    }
    // Grass along the bottom.
    const rand = seeded(77)
    for (let i = 0; i < w / 3; i++) {
      const x = rand() * w
      const len = h * (0.04 + rand() * 0.08)
      const lean = (rand() - 0.5) * len * 0.6
      g.strokeStyle = rand() < 0.5 ? 'rgba(110,160,60,0.55)' : 'rgba(140,185,70,0.5)'
      g.lineWidth = 1.5 + rand() * 1.5
      g.beginPath()
      g.moveTo(x, h)
      g.quadraticCurveTo(x + lean * 0.3, h - len * 0.6, x + lean, h - len)
      g.stroke()
    }
    // Wildflowers peeking in at the bottom corners.
    const petals = ['#ffffff', '#f6c6e0', '#c9b8ff', '#ffe27a']
    for (let i = 0; i < 9; i++) {
      const left = i % 2 === 0
      const x = left ? rand() * w * 0.3 : w - rand() * w * 0.3
      const y = h - rand() * h * 0.1
      flower(g, x, y, 8 + rand() * 8, petals[i % petals.length], rand() * Math.PI)
    }
    // Soft warm vignette.
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.8)
    v.addColorStop(0, 'rgba(160,110,20,0)')
    v.addColorStop(1, 'rgba(160,110,20,0.22)')
    g.fillStyle = v
    g.fillRect(0, 0, w, h)
    return c
  }

  private drawPlaying(game: Game, now: number): void {
    const r = this.radius
    for (const d of this.departing) {
      const k = clamp((now - d.leftAt) / DEPART_MS, 0, 1)
      this.ring(d.x, d.y, r * (1 - 0.5 * k), beeColor(d.color), 1 - k)
    }
    const counting = game.phase === 'counting'
    const t = (now - game.countdownStart) / 1000
    for (const f of game.fingers.values()) {
      const color = beeColor(f.color)
      const appear = easeOutBack(clamp((now - f.joinedAt) / APPEAR_MS, 0, 1))
      // A nervous flinch that quickens while the bee hovers about. No countdown ring.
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
      const color = beeColor(f.color)
      if (!st || t < 0) {
        const tremble = this.reducedMotion ? 0 : Math.sin(now / 22 + f.id) * 1.5
        this.glowRing(f.x + tremble, f.y, r, color, 1)
        continue
      }
      // Stung: the ring puffs up red and throbs.
      const k = easeOutCubic(clamp(t / SWELL_MS, 0, 1))
      const puff = this.reducedMotion ? 0.15 * k : 0.25 * easeOutElastic(clamp(t / SWELL_MS, 0, 1))
      const throb = this.reducedMotion ? 0 : Math.sin(now / 160 + f.id) * 0.03 * k
      const rr = r * (1 + puff + throb)
      this.welt(f, rr, k)
      this.glowRing(f.x, f.y, rr, mixColor(color, STUNG, k * 0.7), 1 - 0.3 * k)
      this.stinger(f, st, k)
      if (!this.reducedMotion) this.painLines(f, rr, now, k)
    }

    const winner = game.fingers.get(result.winnerId)
    if (winner && now < result.revealAt) {
      const tremble = this.reducedMotion ? 0 : Math.sin(now / 22 + winner.id) * 1.5
      this.glowRing(winner.x + tremble, winner.y, r, beeColor(winner.color), 1)
    }
  }

  private planStrikes(game: Game): void {
    const result = game.result!
    const lines = [...BEE_LOSER_LINES].sort(() => Math.random() - 0.5)
    this.strikes = result.eliminations.map((fingerId, i) => ({
      fingerId,
      at: eliminationTime(game, i),
      line: lines[i % lines.length],
      dir: null,
      tilt: (Math.random() - 0.5) * 0.8,
    }))
    this.strikeRound = game.round
  }

  /** A swollen, angry red bump under the finger. */
  private welt(f: Finger, r: number, k: number): void {
    const { ctx } = this
    const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 1.05)
    g.addColorStop(0, `rgba(255,120,120,${0.85 * k})`)
    g.addColorStop(0.35, `rgba(235,70,90,${0.65 * k})`)
    g.addColorStop(1, `rgba(220,60,80,0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(f.x, f.y, r * 1.05, 0, Math.PI * 2)
    ctx.fill()
    // A pale, raised center.
    ctx.fillStyle = `rgba(255,225,220,${0.75 * k})`
    ctx.beginPath()
    ctx.arc(f.x, f.y, r * 0.18 * k, 0, Math.PI * 2)
    ctx.fill()
  }

  /** The stinger left behind, with its venom sac. */
  private stinger(f: Finger, st: Strike, k: number): void {
    if (k <= 0) return
    const { ctx } = this
    const r = this.radius
    const a = (st.dir ?? 0) + Math.PI + st.tilt
    ctx.save()
    ctx.translate(f.x, f.y)
    ctx.rotate(a)
    ctx.fillStyle = '#1a1006'
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(r * 0.45, -3)
    ctx.lineTo(r * 0.45, 3)
    ctx.closePath()
    ctx.fill()
    ctx.fillStyle = '#c99a3a'
    ctx.beginPath()
    ctx.ellipse(r * 0.52, 0, r * 0.1, r * 0.07, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  /** Cartoon throb lines radiating from the sting. */
  private painLines(f: Finger, r: number, now: number, k: number): void {
    const { ctx } = this
    const pulse = 0.5 + 0.5 * Math.sin(now / 120 + f.id)
    ctx.save()
    ctx.strokeStyle = `rgba(200,30,50,${0.75 * k})`
    ctx.lineWidth = 3
    ctx.lineCap = 'round'
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + f.id
      const r0 = r + 8 + pulse * 4
      const r1 = r0 + 10 + pulse * 6
      ctx.beginPath()
      ctx.moveTo(f.x + Math.cos(a) * r0, f.y + Math.sin(a) * r0)
      ctx.lineTo(f.x + Math.cos(a) * r1, f.y + Math.sin(a) * r1)
      ctx.stroke()
    }
    ctx.restore()
  }

  /** A quick hot flash on every sting. */
  private drawStingFlash(now: number): void {
    if (this.reducedMotion) return
    let flash = 0
    for (const st of this.strikes) {
      const t = now - st.at
      if (t >= 0 && t < 240) flash = Math.max(flash, 1 - t / 240)
    }
    if (flash <= 0) return
    this.ctx.fillStyle = `rgba(255,70,60,${0.25 * flash})`
    this.ctx.fillRect(0, 0, this.w, this.h)
  }

  /** The loser's line pops in once they're stung, and stays. */
  private drawLoserLine(game: Game, st: Strike, now: number): void {
    const f = game.fingers.get(st.fingerId)
    const t = now - st.at
    if (!f || t < 120) return
    const r = this.radius
    const pop = this.reducedMotion ? 1 : easeOutBack(clamp((t - 120) / 380, 0, 1))
    const bob = this.reducedMotion ? 0 : Math.sin(now / 300 + f.id) * 3
    const above = f.y - r - 90 > 0
    const y = above ? f.y - r - 52 + bob : f.y + r + 56 + bob
    this.headline(st.line, f.x, y, 32, '#ffffff', '#a3122a', pop)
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

    // Warm honey light pools around the survivor.
    const pulse = 0.5 + 0.5 * Math.sin(t / 300)
    const far = Math.max(this.w, this.h) * 0.6
    const light = ctx.createRadialGradient(winner.x, winner.y, 0, winner.x, winner.y, far)
    light.addColorStop(0, withAlpha(HONEY, 0.4 + 0.08 * pulse))
    light.addColorStop(1, withAlpha(HONEY, 0))
    ctx.fillStyle = light
    ctx.fillRect(0, 0, this.w, this.h)

    const grow = this.reducedMotion ? easeOutCubic(clamp(t / 500, 0, 1)) : easeOutElastic(clamp(t / 1000, 0, 1))
    const wr = r * (1 + 0.5 * grow)
    // A ring of petals opens around them like a flower.
    ctx.save()
    ctx.translate(winner.x, winner.y)
    ctx.rotate(t / 4000)
    const open = easeOutBack(clamp(t / 700, 0, 1))
    const n = 12
    for (let i = 0; i < n; i++) {
      ctx.save()
      ctx.rotate((i / n) * Math.PI * 2)
      ctx.fillStyle = i % 2 ? '#fff3c4' : '#ffe07a'
      ctx.strokeStyle = 'rgba(190,120,10,0.5)'
      ctx.lineWidth = 1.2
      ctx.beginPath()
      ctx.ellipse(wr + 14 * open, 0, 22 * open, 9 * open, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
    const color = mixColor(beeColor(winner.color), HONEY, 0.35)
    this.glowRing(winner.x, winner.y, wr, color, 1, 9)

    // A bright golden burst.
    if (!this.reducedMotion) {
      const flash = Math.max(0, 1 - t / 200) * 0.6
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,240,180,${flash})`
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
    const fill = ctx.createLinearGradient(0, cy - size / 2, 0, cy + size / 2)
    fill.addColorStop(0, '#ffd24a')
    fill.addColorStop(1, '#d98a06')
    ctx.lineJoin = 'round'
    ctx.lineWidth = 6
    ctx.strokeStyle = '#5a3500'
    ctx.strokeText('Choozie', cx, cy)
    ctx.fillStyle = fill
    ctx.fillText('Choozie', cx, cy)
    // Honey drips from the letters.
    ctx.fillStyle = '#e99a0c'
    const drips = [0.1, 0.3, 0.52, 0.7, 0.9]
    drips.forEach((d, i) => {
      const x = cx - width / 2 + d * width
      const len = size * 0.28 * (0.5 + 0.5 * ((Math.sin(now / 1500 + i * 2.1) + 1) / 2))
      const y0 = cy + size * 0.3
      ctx.beginPath()
      ctx.roundRect(x - 3, y0 - 2, 6, len, 3)
      ctx.fill()
      ctx.beginPath()
      ctx.arc(x, y0 + len, 5, 0, Math.PI * 2)
      ctx.fill()
    })
    ctx.restore()
  }
}

/** A simple five-petal wildflower. */
function flower(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot: number): void {
  g.save()
  g.translate(x, y)
  g.strokeStyle = 'rgba(90,140,50,0.7)'
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(0, r * 4)
  g.stroke()
  g.rotate(rot)
  g.fillStyle = color
  for (let i = 0; i < 5; i++) {
    g.save()
    g.rotate((i / 5) * Math.PI * 2)
    g.beginPath()
    g.ellipse(r * 0.8, 0, r * 0.75, r * 0.42, 0, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  g.fillStyle = '#f0b417'
  g.beginPath()
  g.arc(0, 0, r * 0.42, 0, Math.PI * 2)
  g.fill()
  g.restore()
}
