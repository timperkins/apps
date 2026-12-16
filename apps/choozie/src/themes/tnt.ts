import { sounds } from '../audio/sound'
import { playSample } from '../audio/samples'
import { eliminationTime } from '../render/base'
import { FUSE_MS, TntRenderer } from '../render/tnt'
import type { Theme } from './types'

const BOOMS = Array.from({ length: 4 }, (_, i) => `/sounds/tnt/boom-${i + 1}.mp3`)
const FUSES = Array.from({ length: 4 }, (_, i) => `/sounds/tnt/fuse-${i + 1}.mp3`)
const WINNERS = Array.from({ length: 4 }, (_, i) => `/sounds/tnt/winner-${i + 1}.mp3`)
const MUSIC = '/sounds/tnt/background-loop.mp3'

const shuffled = (list: readonly string[]) => [...list].sort(() => Math.random() - 0.5)

let booms: string[] = []
let boomRound = -1
let fuseRound = -1
let fusesPlayed = 0

export const tntTheme: Theme = {
  id: 'tnt',
  name: 'TNT',
  background: '#1a1210',
  // No countdown ring. The round is decided a little before the first blast so the loser's
  // fuse can visibly burn down; that blast still lands 2-3 s after the last finger goes down.
  countdownMs: 2000 - FUSE_MS,
  countdownJitterMs: 1000,
  eliminationMs: 1000,
  eliminationJitterMs: 1000,
  eliminationLeadMs: FUSE_MS,
  music: MUSIC,
  musicGain: 0.4,
  preload: [...BOOMS, ...FUSES, ...WINNERS, MUSIC],
  createRenderer: (canvas) => new TntRenderer(canvas),
  onEvent(e, game) {
    // No tick sounds: they'd give away when the first blast is coming.
    if (e.type === 'join') sounds.join(e.color)
    else if (e.type === 'leave') sounds.leave(e.color)
    else if (e.type === 'restart') sounds.restart()
    else if (e.type === 'eliminate') {
      if (boomRound !== game.round) {
        booms = shuffled(BOOMS)
        boomRound = game.round
      }
      playSample(booms[e.index % booms.length], { rate: 0.9 + Math.random() * 0.15 })
    } else if (e.type === 'chosen') {
      playSample(WINNERS[Math.floor(Math.random() * WINNERS.length)])
    }
  },
  update(game, now) {
    // The fuse hisses as it burns down to each loser.
    const result = game.result
    if (!result) return
    if (fuseRound !== game.round) {
      fuseRound = game.round
      fusesPlayed = 0
    }
    while (fusesPlayed < result.eliminations.length && now >= eliminationTime(game, fusesPlayed) - FUSE_MS) {
      playSample(FUSES[fusesPlayed % FUSES.length], { gain: 0.8, rate: 1 + Math.random() * 0.1 })
      fusesPlayed++
    }
  },
}
