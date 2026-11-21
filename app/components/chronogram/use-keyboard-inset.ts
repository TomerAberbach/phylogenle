import { useSyncExternalStore } from 'react'

/**
 * How many pixels of the page an on-screen keyboard covers. Safari on iOS
 * covers the page instead of shrinking it, so only the visual viewport shows
 * the keyboard. Elsewhere the page shrinks, and this is 0
 */
export const useKeyboardInset = (): number =>
  useSyncExternalStore(subscribe, readInset, () => 0)

const subscribe = (onChange: () => void): (() => void) => {
  const viewport = window.visualViewport
  viewport?.addEventListener(`resize`, onChange)
  return () => {
    viewport?.removeEventListener(`resize`, onChange)
  }
}

/** Scaled, so zooming in doesn't count as a keyboard */
const readInset = (): number => {
  const viewport = window.visualViewport
  return viewport
    ? Math.max(
        0,
        Math.round(window.innerHeight - viewport.height * viewport.scale),
      )
    : 0
}
