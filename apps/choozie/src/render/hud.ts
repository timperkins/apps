import type { Theme } from '../themes'
import { clamp, easeOutCubic } from './easing'

/** Theme name, page dots and a swipe hint under the start screen title. */
export function drawThemePicker(
  ctx: CanvasRenderingContext2D,
  themes: readonly Theme[],
  index: number,
  now: number,
  switchedAt: number,
): void {
  const w = window.innerWidth
  const h = window.innerHeight
  const cx = w / 2
  const y = h / 2 + Math.min(64, (w - 48) / 4.2) * 0.5 + 44
  const pop = 1 + 0.25 * (1 - easeOutCubic(clamp((now - switchedAt) / 350, 0, 1)))
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.shadowColor = 'rgba(0,0,0,0.6)'
  ctx.shadowBlur = 8

  ctx.save()
  ctx.translate(cx, y)
  ctx.scale(pop, pop)
  ctx.font = `800 22px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillStyle = '#ffffff'
  const name = themes[index].name
  ctx.fillText(name, 0, 0)
  const half = ctx.measureText(name).width / 2
  ctx.globalAlpha = 0.55
  const nudge = Math.sin(now / 500) * 3
  ctx.fillText('‹', -half - 22 - nudge, -1)
  ctx.fillText('›', half + 22 + nudge, -1)
  ctx.restore()

  const gap = 16
  const x0 = cx - ((themes.length - 1) * gap) / 2
  themes.forEach((_, i) => {
    ctx.fillStyle = i === index ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.3)'
    ctx.beginPath()
    ctx.arc(x0 + i * gap, y + 28, i === index ? 4.5 : 3.5, 0, Math.PI * 2)
    ctx.fill()
  })

  ctx.font = `600 14px system-ui, -apple-system, "Segoe UI", sans-serif`
  ctx.fillStyle = 'rgba(255,255,255,0.55)'
  ctx.fillText('Swipe to change theme', cx, y + 54)
  ctx.restore()
}
