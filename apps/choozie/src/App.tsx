import { useEffect, useRef } from 'react'
import { decodeAll, pauseMusic, preload, setMusic, syncMusic } from './audio/samples'
import { unlockAudio } from './audio/sound'
import { Game, type GameEvent } from './game/machine'
import { easeOutCubic } from './render/easing'
import { drawThemePicker } from './render/hud'
import { THEMES, loadThemeIndex, saveThemeIndex } from './themes'
import type { ThemeRenderer } from './themes/types'
import * as wakeLock from './wakeLock'
import { gameFinished, gameStarted } from './lab'
import './App.css'

/** How far a lone finger has to slide sideways on the start screen to change theme. */
const SWIPE_PX = 60
const SLIDE_MS = 320

interface SwipeStart {
  id: number
  x: number
  y: number
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const game = new Game()
    const renderers = new Map<number, ThemeRenderer>()
    let themeIndex = loadThemeIndex()
    let renderer: ThemeRenderer
    let switchedAt = -Infinity
    let slide: { snapshot: HTMLCanvasElement; dir: number; at: number } | null = null
    let swipeStart: SwipeStart | null = null
    const swiped = new Set<number>()
    let frame = 0

    const applyTheme = () => {
      const theme = THEMES[themeIndex]
      renderer = renderers.get(themeIndex) ?? theme.createRenderer(canvas)
      renderers.set(themeIndex, renderer)
      renderer.resize()
      game.countdownMs = theme.countdownMs
      game.countdownJitterMs = theme.countdownJitterMs ?? 0
      game.eliminationMs = theme.eliminationMs
      game.eliminationJitterMs = theme.eliminationJitterMs ?? 0
      game.eliminationLeadMs = theme.eliminationLeadMs
      preload(theme.preload)
      setMusic(theme.music ?? null, theme.musicGain)
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.background)
      document.body.style.background = theme.background
    }

    const switchTheme = (dir: number) => {
      const snapshot = document.createElement('canvas')
      snapshot.width = canvas.width
      snapshot.height = canvas.height
      snapshot.getContext('2d')?.drawImage(canvas, 0, 0)
      themeIndex = (themeIndex + dir + THEMES.length) % THEMES.length
      saveThemeIndex(themeIndex)
      applyTheme()
      const now = performance.now()
      switchedAt = now
      slide = { snapshot, dir, at: now }
    }

    const playEvents = (events: GameEvent[], now: number) => {
      const theme = THEMES[themeIndex]
      for (const e of events) {
        theme.onEvent(e, game, now)
        if (e.type === 'tick' && e.index === 1) gameStarted() // a countdown is a round
        else if (e.type === 'chosen') gameFinished()
      }
    }

    applyTheme()
    // Warm the other themes' clips too, so a swipe is instantly loud.
    for (const t of THEMES) preload(t.preload)

    const onResize = () => renderer.resize()
    window.addEventListener('resize', onResize)

    const onDown = (e: PointerEvent) => {
      e.preventDefault()
      void unlockAudio().then(() => {
        decodeAll()
        syncMusic()
      })
      wakeLock.acquire()
      canvas.setPointerCapture?.(e.pointerId)
      const now = performance.now()
      const fresh = game.phase === 'idle' && game.fingers.size === 0
      swipeStart = fresh ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null
      playEvents(game.add(e.pointerId, e.clientX, e.clientY, now), now)
    }
    const onMove = (e: PointerEvent) => {
      if (swiped.has(e.pointerId)) return
      game.move(e.pointerId, e.clientX, e.clientY)
      const s = swipeStart
      if (!s || s.id !== e.pointerId) return
      if (game.phase !== 'idle' || game.fingers.size !== 1) {
        swipeStart = null
        return
      }
      const dx = e.clientX - s.x
      const dy = e.clientY - s.y
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) {
        // It was a swipe, not a player: drop the finger quietly and change theme.
        game.remove(e.pointerId, performance.now())
        swiped.add(e.pointerId)
        swipeStart = null
        switchTheme(dx < 0 ? 1 : -1)
      }
    }
    const onUp = (e: PointerEvent) => {
      if (swipeStart?.id === e.pointerId) swipeStart = null
      if (swiped.delete(e.pointerId)) return
      const now = performance.now()
      playEvents(game.remove(e.pointerId, now), now)
    }
    const onHide = () => {
      const hidden = document.visibilityState === 'hidden'
      pauseMusic(hidden)
      if (!hidden) return
      const now = performance.now()
      for (const id of [...game.fingers.keys(), ...game.ignored]) game.remove(id, now)
      swiped.clear()
      swipeStart = null
    }
    const noMenu = (e: Event) => e.preventDefault()

    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointercancel', onUp)
    canvas.addEventListener('lostpointercapture', onUp)
    window.addEventListener('contextmenu', noMenu)
    document.addEventListener('visibilitychange', onHide)

    const loop = () => {
      const now = performance.now()
      const events = game.tick(now)
      playEvents(events, now)
      THEMES[themeIndex].update?.(game, now)
      if (events.some((e) => e.type === 'reset')) wakeLock.release()
      renderer.draw(game, now)

      const ctx = canvas.getContext('2d')!
      if (slide) {
        // The old theme slides off the way the finger swiped.
        const k = easeOutCubic(Math.min(1, (now - slide.at) / SLIDE_MS))
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = 1 - k * 0.5
        ctx.drawImage(slide.snapshot, -slide.dir * canvas.width * k, 0)
        ctx.restore()
        if (k >= 1) slide = null
      }
      if (game.phase === 'idle' && game.fingers.size === 0) drawThemePicker(ctx, THEMES, themeIndex, now, switchedAt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      setMusic(null)
      window.removeEventListener('resize', onResize)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onUp)
      canvas.removeEventListener('lostpointercapture', onUp)
      window.removeEventListener('contextmenu', noMenu)
      document.removeEventListener('visibilitychange', onHide)
      wakeLock.release()
    }
  }, [])

  return <canvas ref={canvasRef} className="stage" />
}
