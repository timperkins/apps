import { sounds } from '../audio/sound'
import { playSample } from '../audio/samples'
import { StinkyRenderer } from '../render/stinky'
import type { Theme } from './types'

const FARTS = Array.from({ length: 8 }, (_, i) => `/sounds/stinky/fart-${i + 1}.mp3`)
const BIG_FARTS = Array.from({ length: 4 }, (_, i) => `/sounds/stinky/big-${i + 1}.mp3`)
const TOOTS = Array.from({ length: 4 }, (_, i) => `/sounds/stinky/toot-${i + 1}.mp3`)
const EWS = Array.from({ length: 2 }, (_, i) => `/sounds/stinky/ew-${i + 1}.mp3`)
/** Chance that a guy groans "Ew, gross!" over a knockout (at most once a round). */
const EW_CHANCE = 0.4
const WINNERS = Array.from({ length: 4 }, (_, i) => `/sounds/stinky/winner-${i + 1}.mp3`)
const MUSIC = '/sounds/stinky/tuba-loop.mp3'

const shuffled = (list: readonly string[]) => [...list].sort(() => Math.random() - 0.5)

let farts: string[] = []
let bigFarts: string[] = []
let orderRound = -1
let ewRound = -1

const randomOf = (list: readonly string[]) => list[Math.floor(Math.random() * list.length)]

export const stinkyTheme: Theme = {
  id: 'stinky',
  name: 'Stinky',
  background: '#26300f',
  // No countdown ring: the first knockout lands 2-3 s in, then one every 1-2 s.
  countdownMs: 2000,
  countdownJitterMs: 1000,
  eliminationMs: 1000,
  eliminationJitterMs: 1000,
  eliminationLeadMs: 0,
  music: MUSIC,
  musicGain: 0.35,
  preload: [...TOOTS, ...EWS, ...FARTS, ...BIG_FARTS, ...WINNERS, MUSIC],
  createRenderer: (canvas) => new StinkyRenderer(canvas),
  onEvent(e, game) {
    // No tick sounds either: they'd give away when the first knockout is coming.
    // Every finger that goes down lets out a little toot.
    if (e.type === 'join') playSample(randomOf(TOOTS), { gain: 0.8, rate: 0.85 + Math.random() * 0.4 })
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'eliminate') {
      // A fresh shuffle each round so every knockout gets its own fart.
      if (orderRound !== game.round) {
        farts = shuffled(FARTS)
        bigFarts = shuffled(BIG_FARTS)
        orderRound = game.round
      }
      // A huge rumbling one with a groan of disgust, plus a regular one for extra stink.
      playSample(bigFarts[e.index % bigFarts.length], { gain: 0.55, rate: 0.95 + Math.random() * 0.1 })
      playSample(farts[e.index % farts.length], { rate: 0.85 + Math.random() * 0.2 })
      if (ewRound !== game.round && Math.random() < EW_CHANCE) {
        ewRound = game.round
        playSample(randomOf(EWS), { at: 0.5 })
      }
    } else if (e.type === 'chosen') {
      playSample(WINNERS[Math.floor(Math.random() * WINNERS.length)])
    }
  },
}
