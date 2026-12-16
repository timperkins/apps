import { seeded } from './base'

/**
 * A top-down hairy spider with eight jointed legs that walk in an alternating gait.
 * The body (with its fur) is painted once to an offscreen sprite; legs are drawn live.
 */

export type SpiderMode = 'wander' | 'hunt' | 'feed' | 'flee'

export interface Spider {
  x: number
  y: number
  heading: number
  speed: number
  /** Body length in CSS pixels. */
  size: number
  gait: number
  turn: number
  mode: SpiderMode
  tx: number
  ty: number
  /** For hunters: when to arrive at the target. */
  arriveAt: number
  seed: number
}

const LEG_ANGLES = [0.55, 1.05, 1.75, 2.35]
const LEG_REACH = [1.4, 1.2, 1.15, 1.45]
const BODY_SPRITES = new Map<string, HTMLCanvasElement>()

export function makeSpider(x: number, y: number, size: number, seed: number): Spider {
  return { x, y, heading: seed * 2.4, speed: 0, size, gait: seed, turn: 0, mode: 'wander', tx: x, ty: y, arriveAt: 0, seed }
}

export function drawSpider(ctx: CanvasRenderingContext2D, s: Spider, dpr: number): void {
  const S = s.size
  const fx = Math.cos(s.heading)
  const fy = Math.sin(s.heading)
  // Hips sit around the front body segment.
  const hipX = s.x + fx * S * 0.12
  const hipY = s.y + fy * S * 0.12
  const stride = S * 0.32
  const rand = seeded(s.seed * 1000 + 7)
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let side = -1; side <= 1; side += 2) {
    for (let i = 0; i < 4; i++) {
      // Alternating tetrapod gait: L1 R2 L3 R4 move together.
      const group = (i + (side > 0 ? 1 : 0)) % 2
      const swing = Math.sin(s.gait + group * Math.PI)
      const a = s.heading + side * LEG_ANGLES[i]
      const reach = S * LEG_REACH[i]
      const restX = hipX + Math.cos(a) * reach
      const restY = hipY + Math.sin(a) * reach
      const tipX = restX + fx * swing * stride
      const tipY = restY + fy * swing * stride
      const baseX = hipX + Math.cos(a) * S * 0.22
      const baseY = hipY + Math.sin(a) * S * 0.22
      // Two-bone leg: the knee bows outward and up from the body.
      const dx = tipX - baseX
      const dy = tipY - baseY
      const d = Math.hypot(dx, dy) || 1
      const seg = reach * 0.56
      const bend = Math.sqrt(Math.max(0, seg * seg - (d / 2) * (d / 2)))
      const nx = (-dy / d) * side * (i < 2 ? 1 : -1)
      const ny = (dx / d) * side * (i < 2 ? 1 : -1)
      const kneeX = baseX + dx / 2 + nx * bend * 0.8
      const kneeY = baseY + dy / 2 + ny * bend * 0.8
      legSegment(ctx, baseX, baseY, kneeX, kneeY, S * 0.17, S * 0.13, rand)
      legSegment(ctx, kneeX, kneeY, tipX, tipY, S * 0.12, S * 0.05, rand)
    }
  }
  ctx.restore()

  const sprite = bodySprite(S, dpr)
  ctx.save()
  ctx.translate(s.x, s.y)
  ctx.rotate(s.heading)
  ctx.drawImage(sprite, -S * 1.25, -S * 0.75, S * 2.1, S * 1.5)
  ctx.restore()
}

function legSegment(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  w0: number,
  w1: number,
  rand: () => number,
): void {
  const dx = x1 - x0
  const dy = y1 - y0
  const len = Math.hypot(dx, dy) || 1
  const nx = -dy / len
  const ny = dx / len
  // Tapered segment.
  ctx.fillStyle = '#20150e'
  ctx.beginPath()
  ctx.moveTo(x0 + nx * w0 / 2, y0 + ny * w0 / 2)
  ctx.lineTo(x1 + nx * w1 / 2, y1 + ny * w1 / 2)
  ctx.lineTo(x1 - nx * w1 / 2, y1 - ny * w1 / 2)
  ctx.lineTo(x0 - nx * w0 / 2, y0 - ny * w0 / 2)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.arc(x0, y0, w0 / 2, 0, Math.PI * 2)
  ctx.fill()
  // Banding near the joint.
  ctx.strokeStyle = 'rgba(150,110,70,0.45)'
  ctx.lineWidth = w0 * 0.35
  ctx.beginPath()
  ctx.moveTo(x0 + dx * 0.12 + nx * w0 * 0.45, y0 + dy * 0.12 + ny * w0 * 0.45)
  ctx.lineTo(x0 + dx * 0.12 - nx * w0 * 0.45, y0 + dy * 0.12 - ny * w0 * 0.45)
  ctx.stroke()
  // Bristles sticking out both sides.
  ctx.strokeStyle = 'rgba(70,50,35,0.9)'
  ctx.lineWidth = 0.6
  ctx.beginPath()
  const hairs = Math.max(6, Math.round(len / 2.2))
  for (let h = 0; h < hairs; h++) {
    const k = (h + 0.5) / hairs
    const px = x0 + dx * k
    const py = y0 + dy * k
    const sideK = h % 2 ? 1 : -1
    const hl = (w0 + (w1 - w0) * k) * (0.5 + rand() * 0.6)
    ctx.moveTo(px, py)
    ctx.lineTo(px + nx * sideK * hl + (dx / len) * hl * 0.6, py + ny * sideK * hl + (dy / len) * hl * 0.6)
  }
  ctx.stroke()
}

/** Pre-render the furry body, pointing +x, centered so the drawImage box lines up. */
function bodySprite(S: number, dpr: number): HTMLCanvasElement {
  const key = `${Math.round(S)}@${dpr}`
  const hit = BODY_SPRITES.get(key)
  if (hit) return hit
  const W = S * 2.1
  const H = S * 1.5
  const c = document.createElement('canvas')
  c.width = Math.ceil(W * dpr)
  c.height = Math.ceil(H * dpr)
  const g = c.getContext('2d')!
  g.scale(dpr, dpr)
  // Spider origin within the sprite.
  g.translate(S * 1.25, S * 0.75)
  const rand = seeded(Math.round(S) * 31 + 5)

  const furBlob = (cx: number, cy: number, rx: number, ry: number, inner: string, outer: string, hairLen: number, hairs: number) => {
    // Halo of fur around the edge.
    g.lineCap = 'round'
    for (let i = 0; i < hairs; i++) {
      const a = rand() * Math.PI * 2
      const ex = cx + Math.cos(a) * rx * (0.75 + rand() * 0.2)
      const ey = cy + Math.sin(a) * ry * (0.75 + rand() * 0.2)
      const l = hairLen * (0.5 + rand())
      const ta = a + (rand() - 0.5) * 0.6
      g.strokeStyle = rand() < 0.35 ? 'rgba(150,118,84,0.75)' : 'rgba(40,27,18,0.85)'
      g.lineWidth = 0.4 + rand() * 0.4
      g.beginPath()
      g.moveTo(ex, ey)
      g.lineTo(ex + Math.cos(ta) * l, ey + Math.sin(ta) * l)
      g.stroke()
    }
    const grad = g.createRadialGradient(cx - rx * 0.2, cy - ry * 0.3, 0, cx, cy, Math.max(rx, ry))
    grad.addColorStop(0, inner)
    grad.addColorStop(1, outer)
    g.fillStyle = grad
    g.beginPath()
    g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2)
    g.fill()
    // Short fur texture over the top.
    for (let i = 0; i < hairs * 1.6; i++) {
      const a = rand() * Math.PI * 2
      const d = Math.sqrt(rand())
      const px = cx + Math.cos(a) * rx * d * 0.92
      const py = cy + Math.sin(a) * ry * d * 0.92
      const ta = Math.atan2(py - cy, (px - cx) * 0.6) + (rand() - 0.5) * 0.8
      const l = hairLen * 0.45 * (0.5 + rand())
      g.strokeStyle = rand() < 0.4 ? 'rgba(170,130,90,0.55)' : 'rgba(20,12,8,0.55)'
      g.lineWidth = 0.45
      g.beginPath()
      g.moveTo(px, py)
      g.lineTo(px + Math.cos(ta) * l, py + Math.sin(ta) * l)
      g.stroke()
    }
  }

  // Abdomen, behind.
  furBlob(-S * 0.55, 0, S * 0.58, S * 0.44, '#5e4029', '#120a05', S * 0.1, 360)
  // Chevron markings down the abdomen.
  g.strokeStyle = 'rgba(196,160,112,0.55)'
  g.lineWidth = S * 0.05
  g.lineCap = 'round'
  for (let i = 0; i < 4; i++) {
    const x = -S * (0.28 + i * 0.17)
    const wv = S * (0.2 - i * 0.03)
    g.beginPath()
    g.moveTo(x - S * 0.06, -wv)
    g.lineTo(x + S * 0.03, 0)
    g.lineTo(x - S * 0.06, wv)
    g.stroke()
  }
  // Cephalothorax.
  furBlob(S * 0.15, 0, S * 0.34, S * 0.29, '#4f3520', '#100804', S * 0.07, 220)
  g.strokeStyle = 'rgba(190,150,100,0.45)'
  g.lineWidth = S * 0.035
  g.beginPath()
  g.moveTo(0, 0)
  g.lineTo(S * 0.32, 0)
  g.stroke()
  // Fangs.
  g.fillStyle = '#120a05'
  for (const side of [-1, 1]) {
    g.beginPath()
    g.ellipse(S * 0.5, side * S * 0.07, S * 0.09, S * 0.055, side * 0.3, 0, Math.PI * 2)
    g.fill()
  }
  // Eyes: two big glossy ones and a row of small ones.
  const eye = (x: number, y: number, r: number) => {
    g.fillStyle = '#050303'
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = 'rgba(255,255,255,0.8)'
    g.beginPath()
    g.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, Math.PI * 2)
    g.fill()
  }
  eye(S * 0.38, -S * 0.07, S * 0.06)
  eye(S * 0.38, S * 0.07, S * 0.06)
  eye(S * 0.32, -S * 0.16, S * 0.035)
  eye(S * 0.32, S * 0.16, S * 0.035)
  eye(S * 0.27, -S * 0.08, S * 0.03)
  eye(S * 0.27, S * 0.08, S * 0.03)

  BODY_SPRITES.set(key, c)
  return c
}

/** Move a spider one frame. Hunters time their run to land exactly at arriveAt. */
export function stepSpider(s: Spider, dt: number, now: number, w: number, h: number, rand: () => number): void {
  let desired = s.heading
  let targetSpeed = 0
  if (s.mode === 'wander') {
    // Meander with occasional pauses, steering back in when near the edge.
    s.turn += (rand() - 0.5) * 6 * dt
    s.turn *= 1 - 1.5 * dt
    desired = s.heading + s.turn
    const margin = s.size * 2
    if (s.x < margin || s.x > w - margin || s.y < margin || s.y > h - margin) {
      desired = Math.atan2(h / 2 - s.y, w / 2 - s.x)
    }
    const pause = Math.sin(now / 1700 + s.seed * 3) > 0.55
    targetSpeed = pause ? 0 : s.size * (1.6 + Math.sin(now / 900 + s.seed) * 0.6)
  } else if (s.mode === 'hunt') {
    const dx = s.tx - s.x
    const dy = s.ty - s.y
    const d = Math.hypot(dx, dy)
    desired = Math.atan2(dy, dx)
    const left = Math.max(0.05, (s.arriveAt - now) / 1000)
    targetSpeed = d < 2 ? 0 : d / left
    if (d < 2 || now >= s.arriveAt) {
      s.x = s.tx
      s.y = s.ty
      s.mode = 'feed'
    }
  } else if (s.mode === 'feed') {
    // Sit on the catch and slowly turn it over.
    s.heading += dt * 0.8
    s.gait += dt * 9
    s.speed = 0
    return
  } else if (s.mode === 'flee') {
    desired = Math.atan2(s.y - s.ty, s.x - s.tx)
    targetSpeed = s.size * 9
  }
  let diff = desired - s.heading
  diff = Math.atan2(Math.sin(diff), Math.cos(diff))
  const turnRate = s.mode === 'hunt' || s.mode === 'flee' ? 10 : 3
  s.heading += clampAbs(diff, turnRate * dt)
  s.speed += (targetSpeed - s.speed) * Math.min(1, dt * (s.mode === 'hunt' ? 20 : 6))
  s.x += Math.cos(s.heading) * s.speed * dt
  s.y += Math.sin(s.heading) * s.speed * dt
  s.gait += (s.speed / (s.size * 0.32)) * dt * 0.9
}

function clampAbs(v: number, max: number): number {
  return Math.max(-max, Math.min(max, v))
}
