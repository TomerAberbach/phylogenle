import type { Mode } from './game.ts'
import type { TimeScale } from './geological-zoom.ts'
import { updatePuzzleCookie } from './puzzle-cookie.ts'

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
  let stored: unknown
  try {
    stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? `{}`)
  } catch {
    return DEFAULT_SETTINGS
  }
  if (typeof stored !== `object` || stored === null) {
    return DEFAULT_SETTINGS
  }
  return {
    mode:
      `mode` in stored && stored.mode === `hard`
        ? `hard`
        : DEFAULT_SETTINGS.mode,
    timeScale:
      `timeScale` in stored && stored.timeScale === `true`
        ? `true`
        : DEFAULT_SETTINGS.timeScale,
  }
}

export const storeSettings = (settings: Settings): void => {
  updatePuzzleCookie({ timeScale: settings.timeScale })
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // The game still works without storage, and forgets on reload
  }
}
