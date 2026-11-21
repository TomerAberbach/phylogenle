import type { Closeness } from '~/closeness.ts'

/**
 * Each Closeness's background and text colors, spelled out so Tailwind finds
 * the class names
 */
export const CLOSENESS_CLASSES: Record<Closeness, string> = {
  0: `bg-closeness-0 text-ink`,
  1: `bg-closeness-1 text-ink`,
  2: `bg-closeness-2 text-ink`,
  3: `bg-closeness-3 text-ink`,
  4: `bg-closeness-4 text-white`,
}
