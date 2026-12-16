import { FADE_OUT_MS, type Finger, type Game } from '../game/machine'
import { BaseRenderer, eliminationTime, seeded, titleFont } from './base'
import { clamp, easeOutBack, easeOutCubic, easeOutElastic, mixColor, withAlpha } from './easing'

const BG_TOP = '#26300f'
const BG_BOTTOM = '#4b3b10'
const INK = '#1c1a07'
const GAS = ['#b6d43a', '#93b82c', '#d4cf3c', '#7fa32a']
const ROTTEN = '#6e5a2c'
const GOLD = '#ffd23f'
const APPEAR_MS = 350
const DEPART_MS = 220
const PUFF_MS = 1600
const WORDS = ['PFFFT!', 'BRAAAP!', 'TOOT!', 'PFRRRT!', 'BLORP!', 'FWEEP!', 'THPPPT!', 'PARP!', 'BRRRT!', 'POOT!']

/** Gross-but-distinct ring colors for this theme. */
export const STINKY_COLORS = [
  '#c6e03a', // pea soup
  '#ffcf33', // mustard
  '#8fd16a', // pickle
  '#e39b4a', // cheddar
  '#d9e88b', // sour milk
  '#b98a52', // gravy
  '#a8c94a', // broccoli
  '#f2a65a', // nacho
  '#7cc6a2', // swamp
  '#e8d7a0', // onion
] as const

const stinkyColor = (i: number) => STINKY_COLORS[i % STINKY_COLORS.length]

interface Puff {
  dx: number
  dy: number
  vx: number
  vy: number
  r: number
  grow: number
  color: string
}

interface Knockout {
  fingerId: number
  at: number
  word: string
  tilt: number
  puffs: Puff[]
}

interface Paper {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  spin: number
  len: number
  sway: number
}

/** Murky green fog, fingers wobble like jelly, and each knockout is a gas cloud. */
export class StinkyRenderer extends BaseRenderer {
  private knockRound = -1
  private knockouts: Knockout[] = []
  private paperRound = -1
  private paper: Paper[] = []

  draw(game: Game, now: number): void {
    const dt = this.frameDt(now)
    const { ctx } = this
    this.trackDepartures(game, now, DEPART_MS)
    this.drawBackground(now)

    const fade = game.phase === 'fading' ? 1 - clamp((now - game.fadeStart) / FADE_OUT_MS, 0, 1) : 1
    ctx.save()
    ctx.globalAlpha = fade
    // Every fart rattles the screen a little.
    let shake = 0
    if (game.result && !this.reducedMotion) {
      for (let i = 0; i < game.result.eliminations.length; i++) {
        const t = now - eliminationTime(game, i)
        if (t >= 0 && t < 400) shake += Math.sin(t / 16) * 7 * (1 - t / 400)
      }
    }
    ctx.translate(shake, shake * 0.4)
    if (game.result) this.drawResult(game, now, dt)
    else this.drawPlaying(game, now)
    ctx.restore()

    if (game.phase === 'idle' && game.fingers.size === 0) this.drawZeroState(now)
  }

  private drawBackground(now: number): void {
    const { ctx, w, h } = this
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, BG_TOP)
    bg.addColorStop(1, BG_BOTTOM)
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
    // Slow drifting fog banks.
    const t = this.reducedMotion ? 0 : now / 1000
    for (let i = 0; i < 5; i++) {
      const x = ((i * 0.27 + t * 0.012 * (i % 2 ? 1 : -1)) % 1.4) * w * 1.1 - w * 0.2
      const y = h * (0.15 + 0.18 * i) + Math.sin(t * 0.3 + i) * 20
      const r = Math.max(w, h) * (0.35 + 0.05 * i)
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, withAlpha(GAS[i % GAS.length], 0.09))
      g.addColorStop(1, withAlpha(GAS[i % GAS.length], 0))
      ctx.fillStyle = g
      ctx.fillRect(0, 0, w, h)
    }
  }

  private drawPlaying(game: Game, now: number): void {
    const r = this.radius
    for (const d of this.departing) {
      const k = clamp((now - d.leftAt) / DEPART_MS, 0, 1)
      this.ring(d.x, d.y, r * (1 - 0.5 * k), stinkyColor(d.color), 1 - k)
    }
    const counting = game.phase === 'counting'
    const progress = game.progress(now)
    for (const f of game.fingers.values()) {
      const color = stinkyColor(f.color)
      const appear = easeOutBack(clamp((now - f.joinedAt) / APPEAR_MS, 0, 1))
      const wobble = counting ? 0.06 + 0.08 * progress : 0.04
      this.wisps(f.x, f.y, r, color, now, f.id, counting ? 0.35 + 0.5 * progress : 0.25)
      this.blob(f.x, f.y, r * appear, color, now, f.id, wobble, 0.22)
      if (counting) this.arc(f.x, f.y, r + 16, progress, color, 'rgba(0,0,0,0.25)')
    }
  }

  private drawResult(game: Game, now: number, dt: number): void {
    const result = game.result!
    const r = this.radius
    if (this.knockRound !== game.round) this.planKnockouts(game)

    const knockedAt = new Map(this.knockouts.map((k) => [k.fingerId, k.at]))
    const revealT = now - result.revealAt

    for (const f of game.fingers.values()) {
      if (f.id === result.winnerId) continue
      const at = knockedAt.get(f.id) ?? result.revealAt
      const t = now - at
      const color = stinkyColor(f.color)
      if (t < 0) {
        // Waiting to find out: nervous jiggle.
        this.blob(f.x, f.y, r, color, now, f.id, 0.1, 0.22)
        continue
      }
      const k = easeOutCubic(clamp(t / 500, 0, 1))
      const shade = mixColor(color, ROTTEN, 0.85 * k)
      this.wisps(f.x, f.y, r * (1 - 0.25 * k), shade, now, f.id, 0.6)
      this.blob(f.x, f.y, r * (1 - 0.25 * k), shade, now, f.id, 0.05, 0.16)
      this.flies(f.x, f.y, r * 0.9, now, f.id, clamp(t / 700, 0, 1))
    }

    const winner = game.fingers.get(result.winnerId)
    if (!winner) return
    const wColor = stinkyColor(winner.color)
    if (revealT < 0) {
      const tension = 0.1 + 0.1 * clamp(1 - -revealT / 2000, 0, 1)
      this.blob(winner.x, winner.y, r, wColor, now, winner.id, tension, 0.24)
    } else {
      this.drawWinner(game, winner, now, revealT, dt)
    }

    for (const k of this.knockouts) this.drawKnockout(game, k, now)
  }

  private planKnockouts(game: Game): void {
    const result = game.result!
    const rand = seeded(game.round * 7919 + 17)
    const words = [...WORDS].sort(() => rand() - 0.5)
    this.knockouts = result.eliminations.map((fingerId, i) => ({
      fingerId,
      at: eliminationTime(game, i),
      word: words[i % words.length],
      tilt: (rand() - 0.5) * 0.5,
      puffs: Array.from({ length: 16 }, () => {
        const a = rand() * Math.PI * 2
        const speed = 40 + rand() * 120
        return {
          dx: Math.cos(a) * 10,
          dy: Math.sin(a) * 10,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed * 0.7 - 30,
          r: 14 + rand() * 18,
          grow: 30 + rand() * 50,
          color: GAS[Math.floor(rand() * GAS.length)],
        }
      }),
    }))
    this.knockRound = game.round
  }

  private drawKnockout(game: Game, k: Knockout, now: number): void {
    const f = game.fingers.get(k.fingerId)
    const t = now - k.at
    if (!f || t < 0 || t > PUFF_MS) return
    const { ctx } = this
    const s = t / 1000
    const life = 1 - t / PUFF_MS
    // Gas cloud billows out and drifts up.
    for (const p of k.puffs) {
      const x = f.x + p.dx + p.vx * s * (1 - s * 0.25)
      const y = f.y + p.dy + p.vy * s - 25 * s * s
      const rr = p.r + p.grow * easeOutCubic(clamp(s / 1.2, 0, 1))
      const g = ctx.createRadialGradient(x, y, 0, x, y, rr)
      g.addColorStop(0, withAlpha(p.color, 0.7 * life))
      g.addColorStop(1, withAlpha(p.color, 0))
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, rr, 0, Math.PI * 2)
      ctx.fill()
    }
    // Sound-effect word pops and floats up.
    const pop = easeOutBack(clamp(t / 260, 0, 1))
    const textAlpha = clamp((PUFF_MS - t) / 400, 0, 1)
    ctx.save()
    ctx.globalAlpha *= textAlpha
    ctx.translate(f.x, f.y - this.radius - 30 - s * 40)
    ctx.rotate(k.tilt)
    ctx.scale(pop, pop)
    ctx.font = titleFont(30)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 7
    ctx.strokeStyle = INK
    ctx.strokeText(k.word, 0, 0)
    ctx.fillStyle = '#d8f05a'
    ctx.fillText(k.word, 0, 0)
    ctx.restore()
  }

  private drawWinner(game: Game, winner: Finger, now: number, t: number, dt: number): void {
    const { ctx } = this
    const r = this.radius
    // A golden stink wave washes across the screen.
    const far = Math.hypot(Math.max(winner.x, this.w - winner.x), Math.max(winner.y, this.h - winner.y))
    for (let i = 0; i < 3; i++) {
      const k = clamp((t - i * 220) / 1400, 0, 1)
      if (k <= 0 || k >= 1) continue
      this.ring(winner.x, winner.y, far * easeOutCubic(k), i === 1 ? GOLD : '#c6e03a', (1 - k) * 0.7, 26 * (1 - k) + 4)
    }
    const flood = easeOutCubic(clamp(t / 900, 0, 1))
    const g = ctx.createRadialGradient(winner.x, winner.y, 0, winner.x, winner.y, Math.max(1, far * flood))
    g.addColorStop(0, withAlpha(GOLD, 0.35))
    g.addColorStop(1, withAlpha('#c6e03a', 0.06))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(winner.x, winner.y, Math.max(1, far * flood), 0, Math.PI * 2)
    ctx.fill()

    const grow = this.reducedMotion ? easeOutCubic(clamp(t / 500, 0, 1)) : easeOutElastic(clamp(t / 1000, 0, 1))
    const wr = r * (1 + 0.5 * grow)
    const color = mixColor(stinkyColor(winner.color), GOLD, clamp(t / 500, 0, 1))
    this.wisps(winner.x, winner.y, wr, GOLD, now, winner.id, 0.9)
    this.blob(winner.x, winner.y, wr, color, now, winner.id, 0.05, 0.4)
    this.plunger(winner.x, winner.y - wr, t, now)
    this.flies(winner.x, winner.y, wr * 1.25, now, winner.id + 99, clamp(t / 900, 0, 1), 5)

    const pop = easeOutBack(clamp((t - 300) / 450, 0, 1))
    if (pop > 0) {
      const above = winner.y - wr - 170 > 0
      const bob = this.reducedMotion ? 0 : Math.sin(t / 260) * 5
      const y = above ? winner.y - wr - 105 + bob : winner.y + wr + 58 + bob
      this.headline('You survived the stink!', winner.x, y, 32, '#fff7c2', INK, pop)
    }
    this.drawToiletPaper(game.round, winner, dt)
  }

  /** Toilet-paper streamers burst out and flutter down. */
  private drawToiletPaper(round: number, winner: Finger, dt: number): void {
    if (this.reducedMotion) return
    if (this.paperRound !== round) {
      this.paperRound = round
      this.paper = Array.from({ length: 46 }, () => {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6
        const speed = 300 + Math.random() * 550
        return {
          x: winner.x,
          y: winner.y,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          rot: Math.random() * Math.PI,
          spin: (Math.random() - 0.5) * 8,
          len: 22 + Math.random() * 30,
          sway: Math.random() * Math.PI * 2,
        }
      })
    }
    const { ctx } = this
    for (const p of this.paper) {
      p.vy += 520 * dt
      p.vx *= 1 - 1.6 * dt
      p.vy *= 1 - 0.9 * dt
      p.sway += dt * 5
      p.x += (p.vx + Math.sin(p.sway) * 40) * dt
      p.y += p.vy * dt
      p.rot += p.spin * dt
      if (p.y > this.h + 60) continue
      ctx.save()
      ctx.translate(p.x, p.y)
      ctx.rotate(p.rot)
      ctx.fillStyle = '#fbf8ee'
      ctx.fillRect(-5, -p.len / 2, 10, p.len)
      ctx.strokeStyle = 'rgba(120,110,90,0.5)'
      ctx.lineWidth = 1
      ctx.setLineDash([2, 3])
      for (let y = -p.len / 2 + 8; y < p.len / 2; y += 9) {
        ctx.beginPath()
        ctx.moveTo(-5, y)
        ctx.lineTo(5, y)
        ctx.stroke()
      }
      ctx.restore()
    }
  }

  /** A plunger crown that lands on the winner's head with a boing. */
  private plunger(x: number, top: number, t: number, now: number): void {
    const { ctx } = this
    const drop = this.reducedMotion ? 1 : easeOutBack(clamp((t - 150) / 600, 0, 1))
    if (drop <= 0) return
    const y = top - (1 - drop) * 220 + 6
    const tilt = this.reducedMotion ? 0 : Math.sin(now / 180) * 0.12 * clamp(1 - (t - 700) / 2500, 0.3, 1)
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    // Handle.
    ctx.fillStyle = '#c98a4b'
    ctx.strokeStyle = INK
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.roundRect(-5, -78, 10, 66, 4)
    ctx.fill()
    ctx.stroke()
    // Rubber cup.
    const cup = ctx.createLinearGradient(-30, 0, 30, 0)
    cup.addColorStop(0, '#a3121b')
    cup.addColorStop(0.45, '#ff4a4a')
    cup.addColorStop(1, '#8a0f16')
    ctx.fillStyle = cup
    ctx.beginPath()
    ctx.moveTo(-30, 2)
    ctx.bezierCurveTo(-30, -26, 30, -26, 30, 2)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#6d0b10'
    ctx.beginPath()
    ctx.ellipse(0, 2, 30, 5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.beginPath()
    ctx.ellipse(-12, -12, 5, 8, -0.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  /** A jelly-like ring whose edge ripples. */
  private blob(x: number, y: number, r: number, color: string, now: number, seed: number, wobble: number, fill: number): void {
    if (r <= 0) return
    const { ctx } = this
    const t = this.reducedMotion ? 0 : now / 1000
    const amp = this.reducedMotion ? 0 : wobble
    ctx.beginPath()
    const n = 40
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2
      const k = 1 + amp * (0.6 * Math.sin(a * 3 + t * 5 + seed) + 0.4 * Math.sin(a * 5 - t * 7 + seed * 2))
      const px = x + Math.cos(a) * r * k
      const py = y + Math.sin(a) * r * k
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    ctx.closePath()
    ctx.fillStyle = withAlpha(color, fill)
    ctx.fill()
    ctx.lineWidth = 6
    ctx.strokeStyle = color
    ctx.stroke()
  }

  /** Wavy stink lines rising off a finger. */
  private wisps(x: number, y: number, r: number, color: string, now: number, seed: number, alpha: number): void {
    const { ctx } = this
    const t = this.reducedMotion ? 0 : now / 1000
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = 4
    for (let i = 0; i < 3; i++) {
      const cycle = (t * 0.6 + i / 3 + seed * 0.13) % 1
      const baseX = x + (i - 1) * r * 0.55
      const baseY = y - r - 6 - cycle * 34
      ctx.strokeStyle = withAlpha(color, alpha * Math.sin(cycle * Math.PI))
      ctx.beginPath()
      for (let s = 0; s <= 10; s++) {
        const k = s / 10
        const px = baseX + Math.sin(k * Math.PI * 2 + t * 4 + i) * 6
        const py = baseY - k * 30
        if (s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  /** Little flies buzzing in loops around something smelly. */
  private flies(x: number, y: number, orbit: number, now: number, seed: number, appear: number, count = 2): void {
    if (appear <= 0) return
    const { ctx } = this
    const t = now / 1000
    for (let i = 0; i < count; i++) {
      const sp = 2.4 + ((seed * 13 + i * 7) % 5) * 0.35
      const a = t * sp * (i % 2 ? 1 : -1) + i * 2.1 + seed
      const rr = orbit * (0.85 + 0.25 * Math.sin(t * 3.1 + i))
      const fx = x + Math.cos(a) * rr + Math.sin(t * 17 + i) * 2
      const fy = y + Math.sin(a * 1.3) * rr * 0.7 - orbit * 0.3 * (1 - appear)
      const flap = Math.abs(Math.sin(now / 20 + i))
      ctx.save()
      ctx.globalAlpha *= appear
      ctx.translate(fx, fy)
      ctx.fillStyle = 'rgba(220,235,255,0.7)'
      ctx.beginPath()
      ctx.ellipse(-3, -3, 3.5, 2 + flap * 2, -0.6, 0, Math.PI * 2)
      ctx.ellipse(3, -3, 3.5, 2 + flap * 2, 0.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#111'
      ctx.beginPath()
      ctx.ellipse(0, 0, 3.6, 2.6, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  private drawZeroState(now: number): void {
    const { ctx } = this
    const cx = this.w / 2
    const cy = this.h / 2
    const t = this.reducedMotion ? 0 : now / 1000
    const r = this.radius
    const spots = [
      { x: 0.22, y: 0.2 },
      { x: 0.78, y: 0.27 },
      { x: 0.2, y: 0.78 },
      { x: 0.8, y: 0.83 },
    ]
    spots.forEach((s, i) => {
      const x = s.x * this.w + Math.sin(t * 0.5 + i) * 6
      const y = s.y * this.h + Math.cos(t * 0.4 + i) * 6
      const breathe = 0.5 + 0.5 * Math.sin(t + i * 1.3)
      ctx.save()
      ctx.globalAlpha = 0.35 + 0.35 * breathe
      this.wisps(x, y, r * 0.9, stinkyColor(i), now, i, 0.8)
      this.blob(x, y, r * 0.9, stinkyColor(i), now, i, 0.05, 0.12)
      ctx.restore()
      this.flies(x, y, r * 0.9, now, i, 1, 1)
    })
    const bob = this.reducedMotion ? 0 : Math.sin(now / 600) * 4
    ctx.save()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    let size = 64
    ctx.font = titleFont(size)
    const fit = (this.w - 48) / ctx.measureText('Choozie').width
    if (fit < 1) {
      size = Math.floor(size * fit)
      ctx.font = titleFont(size)
    }
    ctx.lineJoin = 'round'
    ctx.lineWidth = 10
    ctx.strokeStyle = INK
    ctx.strokeText('Choozie', cx, cy + bob)
    const g = ctx.createLinearGradient(0, cy - size / 2, 0, cy + size / 2)
    g.addColorStop(0, '#e8f77a')
    g.addColorStop(1, '#8fb82c')
    ctx.fillStyle = g
    ctx.fillText('Choozie', cx, cy + bob)
    ctx.restore()
    this.wisps(cx, cy - size * 0.1, size * 0.9, '#c6e03a', now, 3, 0.6)
  }
}
