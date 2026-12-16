import { cryptoRng, shuffle, type Rng } from './random'
import { pickTaunts } from './taunts'

/** Default countdown before the pick. */
export const COUNTDOWN_MS = 3000
export const MIN_PLAYERS = 2
export const MAX_FINGERS = 10
/** How long the result stays up at minimum, even if everyone lets go at once. */
export const RESULT_HOLD_MS = 2500
export const FADE_OUT_MS = 600
/** The countdown ticks this often (6 ticks over 3 seconds). */
export const TICK_MS = 500

export type Phase = 'idle' | 'counting' | 'chosen' | 'fading'

export interface Finger {
  id: number
  x: number
  y: number
  /** Index into the color palette; the lowest free index is reused. */
  color: number
  joinedAt: number
  /** Set while the result is showing and this finger has already lifted. */
  lifted: boolean
}

export interface Taunt {
  fingerId: number
  message: string
}

export interface Result {
  winnerId: number
  taunts: Taunt[]
  /** When the countdown ended and the winner was decided. */
  chosenAt: number
  /** Losers in the order they get knocked out; empty when the theme reveals all at once. */
  eliminations: number[]
  /** How long after chosenAt each elimination lands, by index into eliminations. */
  eliminationTimes: number[]
  /** When the winner is shown: chosenAt plus the elimination sequence. */
  revealAt: number
}

export type GameEvent =
  | { type: 'join'; color: number }
  | { type: 'leave'; color: number }
  | { type: 'restart' }
  | { type: 'tick'; index: number }
  | { type: 'eliminate'; fingerId: number; index: number; remaining: number }
  | { type: 'chosen'; winnerColor: number }
  | { type: 'reset' }

export class Game {
  phase: Phase = 'idle'
  readonly fingers = new Map<number, Finger>()
  /** Pointers that touched down while a result was showing; they don't play. */
  readonly ignored = new Set<number>()
  countdownStart = 0
  /** How long this round's countdown lasts; picked fresh at each (re)start. */
  countdownLength = COUNTDOWN_MS
  /** Shortest countdown. Themes with a hidden countdown add some random jitter on top. */
  countdownMs = COUNTDOWN_MS
  countdownJitterMs = 0
  lastRestartAt = -Infinity
  result: Result | null = null
  fadeStart = 0
  /** Bumps every time a new round's result is chosen. */
  round = 0
  /**
   * Gap between knockouts for themes that eliminate fingers one at a time.
   * 0 reveals the winner the instant the countdown ends.
   */
  eliminationMs = 0
  /** Extra random time added to each gap between knockouts, from 0 up to this. */
  eliminationJitterMs = 0
  /** Pause between the countdown ending and the first knockout. */
  eliminationLeadMs = 0
  private ticksFired = 0
  private eliminationsFired = 0
  private revealed = false
  private readonly rng: Rng

  constructor(rng: Rng = cryptoRng) {
    this.rng = rng
  }

  get activeCount(): number {
    return this.fingers.size
  }

  /** 0..1 progress through the countdown, or 0 when not counting. */
  progress(now: number): number {
    if (this.phase !== 'counting') return 0
    return Math.min(1, Math.max(0, (now - this.countdownStart) / this.countdownLength))
  }

  add(id: number, x: number, y: number, now: number): GameEvent[] {
    if (this.phase === 'chosen' || this.phase === 'fading') {
      this.ignored.add(id)
      return []
    }
    if (this.fingers.has(id) || this.fingers.size >= MAX_FINGERS) {
      this.ignored.add(id)
      return []
    }
    const color = this.freeColor()
    this.fingers.set(id, { id, x, y, color, joinedAt: now, lifted: false })
    return [{ type: 'join', color }, ...this.recount(now)]
  }

  move(id: number, x: number, y: number): void {
    const f = this.fingers.get(id)
    if (!f || f.lifted) return
    f.x = x
    f.y = y
  }

  remove(id: number, now: number): GameEvent[] {
    if (this.ignored.delete(id)) return this.maybeFinish(now)
    const f = this.fingers.get(id)
    if (!f) return []
    if (this.phase === 'chosen' || this.phase === 'fading') {
      f.lifted = true
      return this.maybeFinish(now)
    }
    this.fingers.delete(id)
    return [{ type: 'leave', color: f.color }, ...this.recount(now)]
  }

  /** Advance timers. Call once per animation frame. */
  tick(now: number): GameEvent[] {
    const events: GameEvent[] = []
    if (this.phase === 'counting') {
      const elapsed = now - this.countdownStart
      while (this.ticksFired < Math.ceil(this.countdownLength / TICK_MS) - 1 && elapsed >= (this.ticksFired + 1) * TICK_MS) {
        this.ticksFired++
        events.push({ type: 'tick', index: this.ticksFired })
      }
      if (elapsed >= this.countdownLength) {
        this.choose(now)
        events.push(...this.advanceResult(now))
      }
    } else if (this.phase === 'chosen') {
      events.push(...this.advanceResult(now))
      events.push(...this.maybeFinish(now))
    } else if (this.phase === 'fading' && now - this.fadeStart >= FADE_OUT_MS) {
      this.fingers.clear()
      this.result = null
      this.phase = 'idle'
      events.push({ type: 'reset' })
    }
    return events
  }

  private recount(now: number): GameEvent[] {
    if (this.fingers.size >= MIN_PLAYERS) {
      const wasCounting = this.phase === 'counting'
      this.phase = 'counting'
      this.countdownStart = now
      this.countdownLength = this.countdownMs + (this.countdownJitterMs ? this.rng() * this.countdownJitterMs : 0)
      this.ticksFired = 0
      if (wasCounting) {
        this.lastRestartAt = now
        return [{ type: 'restart' }]
      }
      return []
    }
    this.phase = 'idle'
    return []
  }

  private choose(now: number): void {
    const ids = [...this.fingers.keys()]
    const winnerId = ids[Math.floor(this.rng() * ids.length)]
    const losers = ids.filter((id) => id !== winnerId)
    const tauntCount = ids.length >= 4 ? 2 : 1
    const taunted = shuffle(losers, this.rng).slice(0, tauntCount)
    const messages = pickTaunts(taunted.length, this.rng)
    const eliminations = this.eliminationMs > 0 ? shuffle(losers, this.rng) : []
    const eliminationTimes: number[] = []
    let at = this.eliminationLeadMs
    for (let i = 0; i < eliminations.length; i++) {
      eliminationTimes.push(at)
      at += this.eliminationMs + (this.eliminationJitterMs ? this.rng() * this.eliminationJitterMs : 0)
    }
    const revealAt = eliminations.length ? now + at : now
    this.result = {
      winnerId,
      chosenAt: now,
      taunts: taunted.map((fingerId, i) => ({ fingerId, message: messages[i] })),
      eliminations,
      eliminationTimes,
      revealAt,
    }
    this.phase = 'chosen'
    this.eliminationsFired = 0
    this.revealed = false
    this.round++
  }

  /** Fire knockouts and the final reveal as their times come up. */
  private advanceResult(now: number): GameEvent[] {
    const result = this.result
    if (!result) return []
    const events: GameEvent[] = []
    const { eliminations, eliminationTimes } = result
    while (this.eliminationsFired < eliminations.length && now >= result.chosenAt + eliminationTimes[this.eliminationsFired]) {
      const index = this.eliminationsFired++
      events.push({ type: 'eliminate', fingerId: eliminations[index], index, remaining: eliminations.length - index })
    }
    if (!this.revealed && now >= result.revealAt) {
      this.revealed = true
      events.push({ type: 'chosen', winnerColor: this.fingers.get(result.winnerId)!.color })
    }
    return events
  }

  private maybeFinish(now: number): GameEvent[] {
    if (this.phase !== 'chosen') return []
    const allLifted = [...this.fingers.values()].every((f) => f.lifted) && this.ignored.size === 0
    if (allLifted && this.result && now - this.result.revealAt >= RESULT_HOLD_MS) {
      this.phase = 'fading'
      this.fadeStart = now
    }
    return []
  }

  private freeColor(): number {
    const used = new Set([...this.fingers.values()].map((f) => f.color))
    let i = 0
    while (used.has(i)) i++
    return i
  }
}
