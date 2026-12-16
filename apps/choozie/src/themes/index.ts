import { beesTheme } from './bees'
import { classicTheme } from './classic'
import { spidersTheme } from './spiders'
import { stinkyTheme } from './stinky'
import { tntTheme } from './tnt'
import type { Theme } from './types'

export type { Theme } from './types'

export const THEMES: readonly Theme[] = [classicTheme, stinkyTheme, spidersTheme, tntTheme, beesTheme]

const STORAGE_KEY = 'choozie.theme'

export function loadThemeIndex(): number {
  try {
    const id = localStorage.getItem(STORAGE_KEY)
    const i = THEMES.findIndex((t) => t.id === id)
    return i >= 0 ? i : 0
  } catch {
    return 0
  }
}

export function saveThemeIndex(index: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, THEMES[index].id)
  } catch {
    // Private mode or storage full: the theme just won't stick.
  }
}
