import { seeded } from './base'

/**
 * A big, fuzzy honeybee seen from above. The body (fur, stripes, eyes) is painted once to an
 * offscreen sprite; wings, legs, antennae and the stinger are drawn live so they can move.
 */

export type BeeMode = 'wander' | 'stalk' | 'hunt' | 'attack' | 'feed' | 'flee'

export interface Bee {
  x: number
  y: number
  heading: number
  speed: number
  /** Body length in CSS pixels. */
  size: number
  /** Wing-beat phase. */
  flap: number
  turn: number
  mode: BeeMode
  tx: number
  ty: number
  /** For hunters: when to arrive at the target. */
  arriveAt: number
  seed: number
  /** 0..1, how far the stinger is out and jabbing. */
  sting: number
  /** How high it's flying, 0..1: sets the shadow's offset and blur. */
  lift: number
}

const BODY_SPRITES = new Map<string, HTMLCanvasElement>()

export function makeBee(x: number, y: number, size: number, seed: number): Bee {
  return { x, y, heading: seed * 2.4, speed: 0, size, flap: seed, turn: 0, mode: 'wander', tx: x, ty: y, arriveAt: 0, seed, sting: 0, lift: 1 }
}

/** Where the stinger tip sits, relative to the bee's center along its heading. */
export const STINGER_REACH = 1.02

export function drawBee(ctx: CanvasRenderingContext2D, b: Bee, dpr: number, now: number): void {
  const S = b.size
  // A gentle hover bob, even when still.
  const bob = Math.sin(now / 140 + b.seed) * S * 0.03
  ctx.save()
  ctx.translate(b.x, b.y + bob)
  ctx.rotate(b.heading)

  // Shadow on the ground, further away (and blurrier) the higher it flies.
  const off = S * (0.25 + 0.45 * b.lift)
  ctx.save()
  ctx.rotate(-b.heading)
  ctx.translate(off * 0.6, off)
  ctx.rotate(b.heading)
  const sh = ctx.createRadialGradient(-S * 0.15, 0, 0, -S * 0.15, 0, S * 0.9)
  sh.addColorStop(0, `rgba(60,40,10,${0.32 - 0.12 * b.lift})`)
  sh.addColorStop(1, 'rgba(60,40,10,0)')
  ctx.fillStyle = sh
  ctx.beginPath()
  ctx.ellipse(-S * 0.15, 0, S * 0.95, S * 0.55, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  // Legs tucked under, dangling a little as it flies.
  ctx.strokeStyle = '#1c130a'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const sway = Math.sin(now / 200 + i + side) * 0.08
      const hx = S * (0.2 - i * 0.12)
      const hy = side * S * 0.12
      const kx = hx + S * (0.08 - i * 0.12)
      const ky = side * S * (0.34 + sway)
      const fx = kx - S * (0.1 + i * 0.1)
      const fy = side * S * (0.42 + i * 0.04 + sway)
      ctx.lineWidth = S * (0.05 - i * 0.005)
      ctx.beginPath()
      ctx.moveTo(hx, hy)
      ctx.lineTo(kx, ky)
      ctx.lineTo(fx, fy)
      ctx.stroke()
      // Pollen basket on the back legs.
      if (i === 2) {
        ctx.fillStyle = '#e8a417'
        ctx.beginPath()
        ctx.ellipse((kx + fx) / 2, (ky + fy) / 2, S * 0.06, S * 0.04, 0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
  }

  // Stinger, sliding out the back.
  const out = 0.35 + 0.65 * b.sting
  ctx.fillStyle = '#120c06'
  ctx.beginPath()
  ctx.moveTo(-S * 0.86, -S * 0.045)
  ctx.lineTo(-S * (0.86 + 0.16 * out), 0)
  ctx.lineTo(-S * 0.86, S * 0.045)
  ctx.closePath()
  ctx.fill()

  const sprite = bodySprite(S, dpr)
  // The abdomen pumps when it stings.
  const pump = b.sting > 0.05 ? Math.sin(now / 40) * 0.04 * b.sting : 0
  ctx.save()
  ctx.scale(1 + pump, 1 - pump * 0.5)
  ctx.drawImage(sprite, -S * 1.0, -S * 0.5, S * 1.75, S * 1.0)
  ctx.restore()

  // Elbowed antennae, twitching.
  ctx.strokeStyle = '#1a1108'
  ctx.lineWidth = S * 0.03
  for (const side of [-1, 1]) {
    const tw = Math.sin(now / 170 + side * 1.3 + b.seed) * 0.12 + b.sting * 0.25
    const ax = S * 0.62
    const ay = side * S * 0.06
    const ex = ax + S * 0.16
    const ey = ay + side * S * (0.12 + tw * 0.4)
    const tx = ex + S * 0.2
    const ty = ey + side * S * (0.02 + tw * 0.2)
    ctx.beginPath()
    ctx.moveTo(ax, ay)
    ctx.lineTo(ex, ey)
    ctx.lineTo(tx, ty)
    ctx.stroke()
  }

  // Two pairs of wings beating so fast they blur: draw a few ghosted positions.
  const beat = b.flap
  for (let ghost = 0; ghost < 3; ghost++) {
    const phase = beat - ghost * 0.9
    const spread = 0.55 + 0.5 * Math.sin(phase)
    const alpha = ghost === 0 ? 0.55 : 0.22
    for (const side of [-1, 1]) {
      wing(ctx, S * 0.18, side * S * 0.1, S * 0.78, S * 0.26, Math.PI + side * (0.5 + spread * 0.9), alpha)
      wing(ctx, S * 0.05, side * S * 0.1, S * 0.5, S * 0.17, Math.PI + side * (0.7 + spread * 0.8), alpha * 0.9)
    }
  }
  ctx.restore()
}

/** One translucent wing, anchored at (x, y), swept back by `a`. */
function wing(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, wid: number, a: number, alpha: number): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(a)
  const g = ctx.createLinearGradient(0, 0, len, 0)
  g.addColorStop(0, `rgba(235,245,255,${alpha * 0.9})`)
  g.addColorStop(1, `rgba(200,220,240,${alpha * 0.55})`)
  ctx.fillStyle = g
  ctx.strokeStyle = `rgba(40,40,50,${alpha * 0.8})`
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.bezierCurveTo(len * 0.25, -wid * 0.9, len * 0.85, -wid * 0.7, len, -wid * 0.1)
  ctx.bezierCurveTo(len * 0.95, wid * 0.35, len * 0.4, wid * 0.5, 0, 0)
  ctx.fill()
  ctx.stroke()
  // Veins.
  ctx.lineWidth = 0.5
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.quadraticCurveTo(len * 0.5, -wid * 0.45, len * 0.9, -wid * 0.2)
  ctx.moveTo(len * 0.25, -wid * 0.25)
  ctx.lineTo(len * 0.45, wid * 0.2)
  ctx.moveTo(len * 0.5, -wid * 0.4)
  ctx.lineTo(len * 0.65, wid * 0.1)
  ctx.stroke()
  ctx.restore()
}

/** Pre-render the fuzzy body, pointing +x, so the drawImage box in drawBee lines up. */
function bodySprite(S: number, dpr: number): HTMLCanvasElement {
  const key = `${Math.round(S)}@${dpr}`
  const hit = BODY_SPRITES.get(key)
  if (hit) return hit
  const W = S * 1.75
  const H = S * 1.0
  const c = document.createElement('canvas')
  c.width = Math.ceil(W * dpr)
  c.height = Math.ceil(H * dpr)
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  g.translate(S * 1.0, S * 0.5)
  const rand = seeded(Math.round(S) * 17 + 3)
  const fur = Math.max(1, S / 40)

  const fuzz = (cx: number, cy: number, rx: number, ry: number, colors: string[], len: number, n: number) => {
    g.lineCap = 'round'
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2
      const d = 0.8 + rand() * 0.25
      const ex = cx + Math.cos(a) * rx * d
      const ey = cy + Math.sin(a) * ry * d
      const l = len * (0.5 + rand())
      const ta = a + (rand() - 0.5) * 0.7
      g.strokeStyle = colors[Math.floor(rand() * colors.length)]
      g.lineWidth = 0.5 + rand() * 0.5
      g.beginPath()
      g.moveTo(ex, ey)
      g.lineTo(ex + Math.cos(ta) * l, ey + Math.sin(ta) * l)
      g.stroke()
    }
  }

  // Abdomen: amber and black bands, rounded, with a sheen.
  const ax = -S * 0.42
  const arx = S * 0.46
  const ary = S * 0.3
  fuzz(ax, 0, arx, ary, ['rgba(214,150,30,0.8)', 'rgba(40,25,8,0.8)'], S * 0.06, Math.round(260 * fur * fur))
  g.save()
  g.beginPath()
  g.ellipse(ax, 0, arx, ary, 0, 0, Math.PI * 2)
  g.clip()
  const base = g.createRadialGradient(ax + arx * 0.2, -ary * 0.35, 0, ax, 0, arx)
  base.addColorStop(0, '#ffcf4a')
  base.addColorStop(0.6, '#e9a21b')
  base.addColorStop(1, '#a5640a')
  g.fillStyle = base
  g.fillRect(ax - arx, -ary, arx * 2, ary * 2)
  // Black bands, bowed like the segments of a real abdomen.
  g.fillStyle = '#1c1206'
  const bands = [0.12, 0.38, 0.62, 0.84]
  for (let i = 0; i < bands.length; i++) {
    const bx = ax + arx - bands[i] * arx * 2
    const bw = arx * (i === bands.length - 1 ? 0.4 : 0.22)
    g.beginPath()
    g.moveTo(bx, -ary)
    g.quadraticCurveTo(bx - bw * 0.9, 0, bx, ary)
    g.lineTo(bx - bw, ary)
    g.quadraticCurveTo(bx - bw * 1.9, 0, bx - bw, -ary)
    g.closePath()
    g.fill()
  }
  // Fine hairs over the bands.
  for (let i = 0; i < 500 * fur * fur; i++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand())
    const px = ax + Math.cos(a) * arx * d
    const py = Math.sin(a) * ary * d
    g.strokeStyle = rand() < 0.5 ? 'rgba(255,220,130,0.35)' : 'rgba(30,18,5,0.3)'
    g.lineWidth = 0.4
    g.beginPath()
    g.moveTo(px, py)
    g.lineTo(px - S * 0.025, py + (py > 0 ? 1 : -1) * S * 0.012)
    g.stroke()
  }
  const shine = g.createLinearGradient(0, -ary, 0, ary)
  shine.addColorStop(0, 'rgba(255,255,255,0.35)')
  shine.addColorStop(0.35, 'rgba(255,255,255,0)')
  shine.addColorStop(1, 'rgba(0,0,0,0.25)')
  g.fillStyle = shine
  g.fillRect(ax - arx, -ary, arx * 2, ary * 2)
  g.restore()

  // Thorax: a big ball of golden-brown fuzz.
  const tx = S * 0.12
  const tr = S * 0.24
  fuzz(tx, 0, tr, tr, ['rgba(200,140,50,0.9)', 'rgba(120,80,25,0.9)', 'rgba(240,190,90,0.8)'], S * 0.08, Math.round(380 * fur * fur))
  const tg = g.createRadialGradient(tx - tr * 0.3, -tr * 0.3, 0, tx, 0, tr)
  tg.addColorStop(0, '#d9a04a')
  tg.addColorStop(0.7, '#8a5a1c')
  tg.addColorStop(1, '#4a2e0c')
  g.fillStyle = tg
  g.beginPath()
  g.arc(tx, 0, tr, 0, Math.PI * 2)
  g.fill()
  for (let i = 0; i < 420 * fur * fur; i++) {
    const a = rand() * Math.PI * 2
    const d = Math.sqrt(rand()) * 0.95
    const px = tx + Math.cos(a) * tr * d
    const py = Math.sin(a) * tr * d
    const ta = a + (rand() - 0.5) * 1.2
    g.strokeStyle = rand() < 0.5 ? 'rgba(250,205,120,0.5)' : 'rgba(60,35,10,0.45)'
    g.lineWidth = 0.5
    g.beginPath()
    g.moveTo(px, py)
    g.lineTo(px + Math.cos(ta) * S * 0.035, py + Math.sin(ta) * S * 0.035)
    g.stroke()
  }

  // Head with two big glossy compound eyes.
  const hx = S * 0.46
  g.fillStyle = '#20150a'
  g.beginPath()
  g.ellipse(hx, 0, S * 0.13, S * 0.17, 0, 0, Math.PI * 2)
  g.fill()
  fuzz(hx, 0, S * 0.1, S * 0.12, ['rgba(220,170,90,0.7)'], S * 0.04, Math.round(60 * fur))
  for (const side of [-1, 1]) {
    const eg = g.createRadialGradient(hx + S * 0.02, side * S * 0.1, 0, hx, side * S * 0.11, S * 0.1)
    eg.addColorStop(0, '#3a2c22')
    eg.addColorStop(1, '#070504')
    g.fillStyle = eg
    g.beginPath()
    g.ellipse(hx - S * 0.01, side * S * 0.11, S * 0.1, S * 0.065, side * 0.35, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.beginPath()
    g.ellipse(hx + S * 0.02, side * S * 0.09, S * 0.03, S * 0.016, side * 0.35, 0, Math.PI * 2)
    g.fill()
  }
  // Mandibles.
  g.fillStyle = '#3a2610'
  for (const side of [-1, 1]) {
    g.beginPath()
    g.ellipse(S * 0.6, side * S * 0.04, S * 0.04, S * 0.025, side * 0.5, 0, Math.PI * 2)
    g.fill()
  }

  BODY_SPRITES.set(key, c)
  return c
}

/** Fly a bee one frame. Hunters time their dive to land exactly at arriveAt. */
export function stepBee(b: Bee, dt: number, now: number, w: number, h: number, rand: () => number): void {
  let desired = b.heading
  let targetSpeed = 0
  let liftTarget = 1
  // Wings never stop.
  b.flap += dt * 90
  if (b.mode === 'wander') {
    // Lazy loops around the meadow, steering back in near the edge.
    b.turn += (rand() - 0.5) * 8 * dt
    b.turn *= 1 - 1.2 * dt
    desired = b.heading + b.turn
    const margin = b.size * 1.5
    if (b.x < margin || b.x > w - margin || b.y < margin || b.y > h - margin) {
      desired = Math.atan2(h / 2 - b.y, w / 2 - b.x)
    }
    targetSpeed = b.size * (2.2 + Math.sin(now / 700 + b.seed) * 0.9)
  } else if (b.mode === 'hunt') {
    const dx = b.tx - b.x
    const dy = b.ty - b.y
    const d = Math.hypot(dx, dy)
    desired = Math.atan2(dy, dx)
    const left = Math.max(0.05, (b.arriveAt - now) / 1000)
    targetSpeed = d < 2 ? 0 : d / left
    liftTarget = 0.4
    if (d < 2 || now >= b.arriveAt) {
      b.x = b.tx
      b.y = b.ty
      b.mode = 'feed'
    }
  } else if (b.mode === 'stalk') {
    // Hover near a finger, drifting in little darts.
    const dx = b.tx - b.x
    const dy = b.ty - b.y
    const d = Math.hypot(dx, dy)
    desired = d > b.size * 0.4 ? Math.atan2(dy, dx) : b.heading + Math.sin(now / 300) * dt * 2
    targetSpeed = d < b.size * 0.3 ? 0 : Math.min(b.size * 5, d * 3)
    liftTarget = 0.8
  } else if (b.mode === 'attack') {
    // Pinned on the victim, stinger in: pumping and buzzing in place.
    b.x = b.tx + Math.cos(now / 23) * b.size * 0.04
    b.y = b.ty + Math.sin(now / 29) * b.size * 0.04
    b.heading += Math.sin(now / 35) * 0.03
    b.speed = 0
    b.lift += (0.15 - b.lift) * Math.min(1, dt * 12)
    return
  } else if (b.mode === 'feed') {
    // Hang there for a moment, wobbling.
    b.heading += Math.sin(now / 160) * dt * 1.5
    b.speed = 0
    b.lift += (0.5 - b.lift) * Math.min(1, dt * 6)
    return
  } else if (b.mode === 'flee') {
    desired = Math.atan2(b.y - b.ty, b.x - b.tx)
    targetSpeed = b.size * 10
  }
  let diff = desired - b.heading
  diff = Math.atan2(Math.sin(diff), Math.cos(diff))
  const turnRate = b.mode === 'hunt' || b.mode === 'flee' ? 14 : b.mode === 'stalk' ? 7 : 3.5
  b.heading += Math.max(-turnRate * dt, Math.min(turnRate * dt, diff))
  b.speed += (targetSpeed - b.speed) * Math.min(1, dt * (b.mode === 'hunt' ? 20 : 5))
  b.x += Math.cos(b.heading) * b.speed * dt
  b.y += Math.sin(b.heading) * b.speed * dt
  b.lift += (liftTarget - b.lift) * Math.min(1, dt * 4)
}
