import { FADE_OUT_MS, type Finger, type Game } from '../game/machine'
import { BaseRenderer, eliminationTime, seeded, titleFont } from './base'
import { clamp, easeOutBack, easeOutCubic, easeOutElastic, mixColor, withAlpha } from './easing'

/** How long a loser's fuse visibly burns down before the blast. */
export const FUSE_MS = 650
const APPEAR_MS = 350
const DEPART_MS = 220
const SHAKE_MS = 750
const FLASH_MS = 450
const SMOKE_MS = 3200
const BG_TOP = '#1a1210'
const BG_BOTTOM = '#3b2014'
const INK = '#160c08'
const STICK = '#d0302a'
const STICK_DARK = '#8e1d19'
const FIRE = ['#fff6c8', '#ffd23f', '#ff9a1f', '#ff5a14', '#d4260f']
const GOLD = '#ffd23f'
const CHAR = '#120b08'

/** What gets said over each loser as they blow up. */
export const TNT_LOSER_LINES = [
  'Kaboom!',
  'BOOM!',
  'Ka-blam!',
  'Blown away!',
  'Smithereens!',
  'Toasted!',
  'Gone with a bang!',
  'Extra crispy!',
  'Fizz... BOOM!',
  'Kapow!',
  'Lights out!',
  'Blasted!',
]

/** Hot, bright ring colors that pop against the dark quarry. */
export const TNT_COLORS = [
  '#ffcf33', // fuse yellow
  '#3fd0ff', // cool blue
  '#ff6b3d', // ember
  '#7cf05a', // acid green
  '#ff4fa3', // hot pink
  '#b48cff', // violet
  '#2fe0b8', // mint
  '#ff9f1c', // orange
  '#f4f1e8', // chalk
  '#58a6ff', // sky
] as const

const tntColor = (i: number) => TNT_COLORS[i % TNT_COLORS.length]

interface Chunk {
  vx: number
  vy: number
  spin: number
  size: number
  color: string
  kind: 'chunk' | 'spark'
}

interface Puff {
  vx: number
  vy: number
  r: number
  grow: number
  shade: number
}

interface Blast {
  fingerId: number
  at: number
  line: string
  chunks: Chunk[]
  smoke: Puff[]
  scorch: number[]
}

interface Firework {
  at: number
  x: number
  y: number
  color: string
  sparks: { a: number; v: number }[]
}

/**
 * A dark quarry at night. Every finger sits on a bundle of dynamite with a lit fuse; the
 * losers' fuses burn down one at a time and they blow sky high. The winner's fuse fizzles out.
 */
export class TntRenderer extends BaseRenderer {
  private blastRound = -1
  private blasts: Blast[] = []
  private fireworkRound = -1
  private fireworks: Firework[] = []

  draw(game: Game, now: number): void {
    this.frameDt(now)
    const { ctx } = this
    this.trackDepartures(game, now, DEPART_MS)
    if (game.result && this.blastRound !== game.round) this.planBlasts(game)

    // Every blast rocks the whole screen.
    let sx = 0
    let sy = 0
    if (game.result && !this.reducedMotion) {
      for (const b of this.blasts) {
        const t = now - b.at
        if (t < 0 || t >= SHAKE_MS) continue
        const k = (1 - t / SHAKE_MS) ** 2
        sx += Math.sin(t / 11 + b.fingerId) * 26 * k
        sy += Math.cos(t / 13 + b.fingerId * 2) * 20 * k
      }
    }
    ctx.save()
    ctx.translate(sx, sy)
    this.drawBackground(now)

    const fade = game.phase === 'fading' ? 1 - clamp((now - game.fadeStart) / FADE_OUT_MS, 0, 1) : 1
    ctx.save()
    ctx.globalAlpha = fade
    if (game.result) this.drawResult(game, now)
    else this.drawPlaying(game, now)
    ctx.restore()

    if (game.result) {
      ctx.save()
      ctx.globalAlpha = fade
      for (const b of this.blasts) this.drawLoserLine(game, b, now)
      ctx.restore()
    }
    ctx.restore()

    if (game.result) this.drawBlastFlash(now, fade)
    if (game.phase === 'idle' && game.fingers.size === 0) this.drawZeroState(now)
  }

  private drawBackground(now: number): void {
    const { ctx, w, h } = this
    const pad = 40
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, BG_TOP)
    bg.addColorStop(1, BG_BOTTOM)
    ctx.fillStyle = bg
    ctx.fillRect(-pad, -pad, w + pad * 2, h + pad * 2)
    // Warm glow from below, like a fire just off screen.
    const glow = ctx.createRadialGradient(w / 2, h * 1.1, 0, w / 2, h * 1.1, h * 0.8)
    glow.addColorStop(0, 'rgba(255,120,40,0.22)')
    glow.addColorStop(1, 'rgba(255,120,40,0)')
    ctx.fillStyle = glow
    ctx.fillRect(-pad, -pad, w + pad * 2, h + pad * 2)
    // Embers drifting up.
    const t = this.reducedMotion ? 0 : now / 1000
    for (let i = 0; i < 26; i++) {
      const speed = 0.04 + (i % 5) * 0.012
      const cycle = (t * speed + i * 0.137) % 1
      const x = ((i * 0.381) % 1) * w + Math.sin(t * 0.9 + i) * 18
      const y = h * (1.05 - cycle * 1.1)
      const a = 0.55 * Math.sin(cycle * Math.PI)
      this.disc(x, y, 1.5 + (i % 3), i % 2 ? '#ff9a1f' : '#ffd23f', a)
    }
  }

  private drawPlaying(game: Game, now: number): void {
    const r = this.radius
    for (const d of this.departing) {
      const k = clamp((now - d.leftAt) / DEPART_MS, 0, 1)
      this.ring(d.x, d.y, r * (1 - 0.5 * k), tntColor(d.color), 1 - k)
    }
    const counting = game.phase === 'counting'
    // No countdown ring: the fuses just sizzle harder the longer everyone waits.
    const tension = counting ? clamp((now - game.countdownStart) / 2500, 0, 1) : 0
    for (const f of game.fingers.values()) {
      const appear = easeOutBack(clamp((now - f.joinedAt) / APPEAR_MS, 0, 1))
      const jitter = counting && !this.reducedMotion ? 1.5 * tension : 0
      const x = f.x + Math.sin(now / 23 + f.id) * jitter
      const y = f.y + Math.cos(now / 29 + f.id) * jitter
      this.bundle(x, y, r * appear, tntColor(f.color), now, f.id, 1, counting ? 0.6 + 0.6 * tension : 0.5)
    }
  }

  private drawResult(game: Game, now: number): void {
    const result = game.result!
    const r = this.radius
    const blastAt = new Map(this.blasts.map((b) => [b.fingerId, b.at]))

    // Scorch marks go underneath everything else.
    for (const b of this.blasts) {
      const f = game.fingers.get(b.fingerId)
      if (f && now >= b.at) this.scorch(f.x, f.y, r, b, clamp((now - b.at) / 200, 0, 1))
    }

    for (const f of game.fingers.values()) {
      if (f.id === result.winnerId) continue
      const at = blastAt.get(f.id) ?? result.revealAt
      const t = now - at
      if (t < 0) {
        // The fuse burns down for the last stretch before the bang.
        const burn = clamp(1 + t / FUSE_MS, 0, 1)
        const panic = !this.reducedMotion && burn > 0 ? 3 * burn : 0
        const x = f.x + Math.sin(now / 17 + f.id) * panic
        const y = f.y + Math.cos(now / 19 + f.id) * panic
        const swell = 1 + 0.12 * burn * burn
        this.bundle(x, y, r * swell, tntColor(f.color), now, f.id, 1 - burn, 0.8 + burn)
        continue
      }
    }

    const winner = game.fingers.get(result.winnerId)
    if (winner) {
      const revealT = now - result.revealAt
      if (revealT < 0) this.bundle(winner.x, winner.y, r, tntColor(winner.color), now, winner.id, 1, 0.9)
      else this.drawWinner(game, winner, now, revealT)
    }

    for (const b of this.blasts) this.drawBlast(game, b, now)
  }

  private planBlasts(game: Game): void {
    const result = game.result!
    const lines = [...TNT_LOSER_LINES].sort(() => Math.random() - 0.5)
    const rand = seeded(game.round * 104729 + Math.floor(Math.random() * 1e6))
    const scale = this.radius / 45
    this.blasts = result.eliminations.map((fingerId, i) => {
      const f = game.fingers.get(fingerId)
      const color = f ? tntColor(f.color) : STICK
      return {
        fingerId,
        at: eliminationTime(game, i),
        line: lines[i % lines.length],
        chunks: Array.from({ length: 46 }, (_, j) => {
          const a = rand() * Math.PI * 2
          const spark = j % 2 === 0
          const speed = (spark ? 380 + rand() * 520 : 220 + rand() * 380) * scale
          return {
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed - 160 * scale,
            spin: (rand() - 0.5) * 18,
            size: (spark ? 2 + rand() * 2 : 5 + rand() * 9) * scale,
            color: spark ? FIRE[Math.floor(rand() * 3)] : [color, STICK, STICK_DARK, '#2a1a12', '#f4e6c4'][j % 5],
            kind: spark ? 'spark' : 'chunk',
          }
        }),
        smoke: Array.from({ length: 14 }, () => {
          const a = rand() * Math.PI * 2
          const speed = (30 + rand() * 90) * scale
          return {
            vx: Math.cos(a) * speed,
            vy: Math.sin(a) * speed * 0.5 - (40 + rand() * 50) * scale,
            r: (18 + rand() * 18) * scale,
            grow: (50 + rand() * 70) * scale,
            shade: 0.25 + rand() * 0.35,
          }
        }),
        scorch: Array.from({ length: 18 }, () => 0.75 + rand() * 0.6),
      }
    })
    this.blastRound = game.round
  }

  /** The whole screen flashes white-hot, then orange, with each blast. */
  private drawBlastFlash(now: number, fade: number): void {
    if (this.reducedMotion) return
    let flash = 0
    for (const b of this.blasts) {
      const t = now - b.at
      if (t >= 0 && t < FLASH_MS) flash = Math.max(flash, 1 - t / FLASH_MS)
    }
    if (flash <= 0) return
    const { ctx } = this
    ctx.fillStyle = flash > 0.8 ? `rgba(255,248,220,${0.6 * fade})` : withAlpha('#ff8a1f', 0.45 * flash * fade)
    ctx.fillRect(0, 0, this.w, this.h)
  }

  private drawBlast(game: Game, b: Blast, now: number): void {
    const f = game.fingers.get(b.fingerId)
    const t = now - b.at
    if (!f || t < 0) return
    const { ctx } = this
    const r = this.radius
    const s = t / 1000

    // Smoke billows up and lingers.
    if (t < SMOKE_MS) {
      const life = 1 - t / SMOKE_MS
      for (const p of b.smoke) {
        const x = f.x + p.vx * s * (1 - s * 0.2)
        const y = f.y + p.vy * s - 12 * s * s
        const rr = p.r + p.grow * easeOutCubic(clamp(s / 1.4, 0, 1))
        const g = ctx.createRadialGradient(x, y, 0, x, y, rr)
        const grey = Math.round(40 + 60 * p.shade)
        g.addColorStop(0, `rgba(${grey},${grey - 6},${grey - 10},${0.7 * life})`)
        g.addColorStop(1, `rgba(${grey},${grey - 6},${grey - 10},0)`)
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, y, rr, 0, Math.PI * 2)
        ctx.fill()
      }
    }

    // Shockwave.
    const sw = clamp(t / 520, 0, 1)
    if (sw < 1) {
      this.ring(f.x, f.y, r * (1 + 6 * easeOutCubic(sw)), '#fff3c4', (1 - sw) * 0.9, 18 * (1 - sw) + 2)
    }

    // Fireball: a white-hot core blooming into orange and red.
    const fb = clamp(t / 900, 0, 1)
    if (fb < 1) {
      const grow = easeOutCubic(clamp(t / 260, 0, 1))
      const rr = r * (1 + 2.8 * grow) * (1 + 0.15 * fb)
      const alpha = 1 - fb * fb
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + b.fingerId
        const off = rr * 0.35 * grow
        const cx = f.x + Math.cos(a) * off
        const cy = f.y + Math.sin(a) * off - rr * 0.25 * fb
        const pr = rr * (0.55 + 0.1 * (i % 3))
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, pr)
        g.addColorStop(0, withAlpha(FIRE[Math.min(4, Math.floor(fb * 3))], alpha))
        g.addColorStop(0.5, withAlpha(FIRE[Math.min(4, 2 + Math.floor(fb * 2))], alpha * 0.8))
        g.addColorStop(1, withAlpha(FIRE[4], 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(cx, cy, pr, 0, Math.PI * 2)
        ctx.fill()
      }
      const core = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, rr * 0.8)
      core.addColorStop(0, `rgba(255,255,240,${alpha * (1 - fb)})`)
      core.addColorStop(1, 'rgba(255,255,240,0)')
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.arc(f.x, f.y, rr * 0.8, 0, Math.PI * 2)
      ctx.fill()
    }

    // Debris and sparks fly out and fall.
    if (t < 2200) {
      const life = 1 - t / 2200
      ctx.save()
      ctx.lineCap = 'round'
      for (const c of b.chunks) {
        const drag = 1 - Math.min(0.6, s * 0.35)
        const x = f.x + c.vx * s * drag
        const y = f.y + c.vy * s * drag + 700 * s * s
        if (c.kind === 'spark') {
          if (t > 900) continue
          const k = 1 - t / 900
          ctx.strokeStyle = withAlpha(c.color, k)
          ctx.lineWidth = c.size
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.lineTo(x - c.vx * 0.03, y - (c.vy + 1400 * s) * 0.03)
          ctx.stroke()
        } else {
          ctx.save()
          ctx.globalAlpha *= life
          ctx.translate(x, y)
          ctx.rotate(c.spin * s)
          ctx.fillStyle = c.color
          ctx.fillRect(-c.size / 2, -c.size / 3, c.size, (c.size * 2) / 3)
          ctx.restore()
        }
      }
      ctx.restore()
    }

    // Afterwards: a little smoke still curling off the crater.
    if (t > 600) this.smolder(f.x, f.y, r, now, b.fingerId, clamp((t - 600) / 800, 0, 1))
  }

  /** A jagged black blast mark where a finger used to be. */
  private scorch(x: number, y: number, r: number, b: Blast, k: number): void {
    const { ctx } = this
    const n = b.scorch.length
    ctx.save()
    ctx.globalAlpha *= 0.85 * k
    ctx.fillStyle = CHAR
    ctx.beginPath()
    for (let i = 0; i <= n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2
      const spike = i % 2 === 0 ? b.scorch[(i / 2) % n] * 1.5 : 0.95
      const rr = r * spike * (0.6 + 0.4 * k)
      if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr)
    }
    ctx.closePath()
    ctx.fill()
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.1)
    g.addColorStop(0, 'rgba(255,110,30,0.45)')
    g.addColorStop(1, 'rgba(255,110,30,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r * 1.1, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  private smolder(x: number, y: number, r: number, now: number, seed: number, k: number): void {
    const { ctx } = this
    const t = this.reducedMotion ? 0 : now / 1000
    ctx.save()
    ctx.lineCap = 'round'
    for (let i = 0; i < 3; i++) {
      const cycle = (t * 0.5 + i / 3 + seed * 0.21) % 1
      const baseX = x + (i - 1) * r * 0.45
      const baseY = y - r * 0.2 - cycle * r * 1.1
      ctx.strokeStyle = `rgba(150,140,130,${0.5 * Math.sin(cycle * Math.PI) * k})`
      ctx.lineWidth = 7
      ctx.beginPath()
      for (let s = 0; s <= 10; s++) {
        const q = s / 10
        const px = baseX + Math.sin(q * Math.PI * 2 + t * 3 + i) * r * 0.12
        const py = baseY - q * r * 0.9
        if (s === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.stroke()
    }
    ctx.restore()
  }

  /** The loser's line slams in over the crater and hangs there for the rest of the round. */
  private drawLoserLine(game: Game, b: Blast, now: number): void {
    const f = game.fingers.get(b.fingerId)
    const t = now - b.at
    if (!f || t < 90) return
    const r = this.radius
    const pop = this.reducedMotion ? 1 : easeOutBack(clamp((t - 90) / 320, 0, 1))
    const tilt = this.reducedMotion ? 0 : Math.sin(now / 260 + f.id) * 2
    const above = f.y - r - 70 > 0
    const y = above ? f.y - r - 40 + tilt : f.y + r + 44 + tilt
    this.headline(b.line, f.x, y, 32, '#ffd23f', INK, pop)
  }

  private drawWinner(game: Game, winner: Finger, now: number, t: number): void {
    const { ctx } = this
    const r = this.radius
    const far = Math.hypot(Math.max(winner.x, this.w - winner.x), Math.max(winner.y, this.h - winner.y))
    // A golden blast wave of relief.
    for (let i = 0; i < 3; i++) {
      const k = clamp((t - i * 200) / 1300, 0, 1)
      if (k <= 0 || k >= 1) continue
      this.ring(winner.x, winner.y, far * easeOutCubic(k), i === 1 ? '#fff3c4' : GOLD, (1 - k) * 0.7, 24 * (1 - k) + 4)
    }
    const flood = easeOutCubic(clamp(t / 900, 0, 1))
    const g = ctx.createRadialGradient(winner.x, winner.y, 0, winner.x, winner.y, Math.max(1, far * flood))
    g.addColorStop(0, withAlpha(GOLD, 0.32))
    g.addColorStop(1, withAlpha('#ff9a1f', 0.05))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(winner.x, winner.y, Math.max(1, far * flood), 0, Math.PI * 2)
    ctx.fill()

    this.drawFireworks(game.round, winner, t)

    const grow = this.reducedMotion ? easeOutCubic(clamp(t / 500, 0, 1)) : easeOutElastic(clamp(t / 1000, 0, 1))
    const wr = r * (1 + 0.5 * grow)
    const color = mixColor(tntColor(winner.color), GOLD, clamp(t / 500, 0, 1))
    // The fuse fizzles out: no spark, just a wisp of smoke.
    this.bundle(winner.x, winner.y, wr, color, now, winner.id, 1, 0, true)
    if (t < 1500) {
      const k = t / 1500
      const tip = this.fuseTip(winner.x, winner.y, wr, 1)
      for (let i = 0; i < 3; i++) {
        this.disc(tip.x + Math.sin(k * 6 + i) * 6, tip.y - k * 50 - i * 12, 5 + k * 10 + i * 3, '#9a9088', 0.4 * (1 - k))
      }
    }
  }

  /** Bursts of fireworks above the winner. */
  private drawFireworks(round: number, winner: Finger, t: number): void {
    if (this.reducedMotion) return
    if (this.fireworkRound !== round) {
      this.fireworkRound = round
      this.fireworks = Array.from({ length: 6 }, (_, i) => {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4
        const d = 120 + Math.random() * Math.min(this.w, this.h) * 0.35
        return {
          at: 150 + i * 260 + Math.random() * 120,
          x: clamp(winner.x + Math.cos(a) * d, 40, this.w - 40),
          y: clamp(winner.y + Math.sin(a) * d, 40, this.h - 40),
          color: TNT_COLORS[Math.floor(Math.random() * TNT_COLORS.length)],
          sparks: Array.from({ length: 28 }, (_, j) => ({ a: (j / 28) * Math.PI * 2 + Math.random() * 0.1, v: 0.8 + Math.random() * 0.4 })),
        }
      })
    }
    const { ctx } = this
    ctx.save()
    ctx.lineCap = 'round'
    for (const fw of this.fireworks) {
      const ft = t - fw.at
      if (ft < 0 || ft > 1400) continue
      const k = ft / 1400
      const spread = 110 * easeOutCubic(clamp(ft / 700, 0, 1))
      const drop = 40 * k * k
      ctx.lineWidth = 3
      for (const sp of fw.sparks) {
        const d = spread * sp.v
        const x = fw.x + Math.cos(sp.a) * d
        const y = fw.y + Math.sin(sp.a) * d + drop
        ctx.strokeStyle = withAlpha(fw.color, 1 - k)
        ctx.beginPath()
        ctx.moveTo(x, y)
        ctx.lineTo(x - Math.cos(sp.a) * 10 * (1 - k), y - Math.sin(sp.a) * 10 * (1 - k))
        ctx.stroke()
      }
      if (ft < 200) this.disc(fw.x, fw.y, 18 * (1 - ft / 200), '#fff6c8', 0.9)
    }
    ctx.restore()
  }

  /** Where the end of the fuse is, `left` = how much of it is still unburnt (0..1). */
  private fuseTip(x: number, y: number, r: number, left: number): { x: number; y: number } {
    return this.fusePoint(x, y, r, left)
  }

  private fusePoint(x: number, y: number, r: number, q: number): { x: number; y: number } {
    // A lazy S-curve up and to the right off the top of the bundle.
    const sx = x + r * 0.35
    const sy = y - r * 0.85
    return {
      x: sx + q * r * 0.75 + Math.sin(q * Math.PI * 1.5) * r * 0.25,
      y: sy - q * r * 1.0,
    }
  }

  /**
   * The finger's ring wrapped round a bundle of red dynamite sticks, with a fuse sticking out.
   * `left` is how much fuse remains; `spark` scales the crackle at its tip.
   */
  private bundle(x: number, y: number, r: number, color: string, now: number, seed: number, left: number, spark: number, out = false): void {
    if (r <= 0) return
    const { ctx } = this
    // Sticks peek out round the ring like a bundle seen from above.
    ctx.save()
    const n = 7
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.3
      const cx = x + Math.cos(a) * r * 0.62
      const cy = y + Math.sin(a) * r * 0.62
      ctx.fillStyle = STICK
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.3, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = STICK_DARK
      ctx.beginPath()
      ctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.fillStyle = withAlpha(STICK_DARK, 0.85)
    ctx.beginPath()
    ctx.arc(x, y, r * 0.42, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // The player's colored band round the bundle.
    ctx.save()
    ctx.lineWidth = 7
    ctx.strokeStyle = color
    ctx.shadowColor = color
    ctx.shadowBlur = 12
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()

    // Fuse.
    if (left > 0.02) {
      ctx.save()
      ctx.lineCap = 'round'
      ctx.lineWidth = 4
      ctx.strokeStyle = out ? '#3a2a20' : '#5a4636'
      ctx.beginPath()
      for (let s = 0; s <= 16; s++) {
        const p = this.fusePoint(x, y, r, (s / 16) * left)
        if (s === 0) ctx.moveTo(p.x, p.y)
        else ctx.lineTo(p.x, p.y)
      }
      ctx.stroke()
      ctx.restore()
    }
    if (!out && spark > 0) this.spark(this.fusePoint(x, y, r, Math.max(0, left)), now, seed, spark)
  }

  /** A crackling fuse spark. */
  private spark(p: { x: number; y: number }, now: number, seed: number, power: number): void {
    const { ctx } = this
    const flick = this.reducedMotion ? 0.8 : 0.6 + 0.4 * Math.abs(Math.sin(now / 37 + seed * 3))
    const glowR = 22 * power * flick
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, glowR)
    g.addColorStop(0, 'rgba(255,250,210,0.95)')
    g.addColorStop(0.35, 'rgba(255,190,60,0.6)')
    g.addColorStop(1, 'rgba(255,120,20,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2)
    ctx.fill()
    if (this.reducedMotion) return
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = 2
    const rays = Math.round(5 + 5 * power)
    const frame = Math.floor(now / 45)
    const rand = seeded(frame * 31 + seed * 977)
    for (let i = 0; i < rays; i++) {
      const a = rand() * Math.PI * 2
      const len = (6 + rand() * 16) * power
      ctx.strokeStyle = rand() > 0.5 ? '#fff3a0' : '#ffae3a'
      ctx.beginPath()
      ctx.moveTo(p.x + Math.cos(a) * 3, p.y + Math.sin(a) * 3)
      ctx.lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len)
      ctx.stroke()
    }
    ctx.restore()
  }

  private drawZeroState(now: number): void {
    const { ctx } = this
    const cx = this.w / 2
    const cy = this.h / 2
    const t = this.reducedMotion ? 0 : now / 1000
    const r = this.radius
    const spots = [
      { x: 0.22, y: 0.22 },
      { x: 0.78, y: 0.28 },
      { x: 0.2, y: 0.78 },
      { x: 0.8, y: 0.84 },
    ]
    spots.forEach((s, i) => {
      const breathe = 0.5 + 0.5 * Math.sin(t + i * 1.3)
      ctx.save()
      ctx.globalAlpha = 0.35 + 0.35 * breathe
      this.bundle(s.x * this.w, s.y * this.h, r * 0.85, tntColor(i), now, i, 1, 0.6)
      ctx.restore()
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
    g.addColorStop(0, '#ffe066')
    g.addColorStop(1, '#ff5a14')
    ctx.fillStyle = g
    ctx.fillText('Choozie', cx, cy + bob)
    const width = ctx.measureText('Choozie').width
    ctx.restore()
    // A lit fuse trailing off the last letter.
    const ex = cx + width / 2 + 4
    const ey = cy + bob - size * 0.25
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#5a4636'
    ctx.beginPath()
    ctx.moveTo(ex - 6, ey + 6)
    ctx.quadraticCurveTo(ex + 10, ey - 4, ex + 14, ey - 22)
    ctx.stroke()
    ctx.restore()
    this.spark({ x: ex + 14, y: ey - 22 }, now, 9, 0.9)
  }
}
