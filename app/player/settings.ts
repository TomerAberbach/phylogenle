import { isTimeScale } from '../components/chronogram/geological-zoom.ts'
import type { TimeScale } from '../components/chronogram/geological-zoom.ts'
import { isMode } from '../puzzle/mode.ts'
import type { Mode } from '../puzzle/mode.ts'
import { updatePuzzleCookie } from './puzzle-cookie.ts'
import type { SavedPuzzle } from './saved-puzzles.ts'
import { readStoredJson, storeJson } from './storage.ts'

/** The player's choices, which the browser keeps */
export type Settings = {
  /** The mode of each Puzzle the player starts */
  mode: Mode
  /** The Time scale each Puzzle opens with */
  timeScale: TimeScale
}

const STORAGE_KEY = `phylogenle:settings`
const DEFAULT_SETTINGS: Settings = { mode: `default`, timeScale: `zoomed` }

/**
 * Reads the browser's settings, keeping the default for any it can't read. A
 * browser that blocks storage gets the defaults
 */
export const loadSettings = (): Settings => {
  const stored = readStoredJson(STORAGE_KEY)
  if (typeof stored !== `object` || stored === null) {
    return DEFAULT_SETTINGS
  }
  return {
    mode:
      `mode` in stored && isMode(stored.mode)
        ? stored.mode
        : DEFAULT_SETTINGS.mode,
    timeScale:
      `timeScale` in stored && isTimeScale(stored.timeScale)
        ? stored.timeScale
        : DEFAULT_SETTINGS.timeScale,
  }
}

export const storeSettings = (settings: Settings): void => {
  updatePuzzleCookie({ timeScale: settings.timeScale })
  storeJson(STORAGE_KEY, settings)
}

/**
 * A Puzzle's mode: the one its first Guess set, or the player's setting
 * before the first Guess
 */
export const modeOf = (
  saved: SavedPuzzle | undefined,
  settings: Settings,
): Mode =>
  saved !== undefined && saved.guesses.length > 0 ? saved.mode : settings.mode
