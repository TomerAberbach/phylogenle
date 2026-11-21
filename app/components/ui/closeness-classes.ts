import type { Closeness } from '~/puzzle/closeness.ts'

/** Each Closeness's background color, spelled out so Tailwind finds it */
export const CLOSENESS_BACKGROUNDS: Record<Closeness, string> = {
  0: `bg-closeness-0`,
  1: `bg-closeness-1`,
  2: `bg-closeness-2`,
  3: `bg-closeness-3`,
  4: `bg-closeness-4`,
}

/** Each Closeness's background and text colors */
export const CLOSENESS_CLASSES: Record<Closeness, string> = {
  0: `${CLOSENESS_BACKGROUNDS[0]} text-ink`,
  1: `${CLOSENESS_BACKGROUNDS[1]} text-ink`,
  2: `${CLOSENESS_BACKGROUNDS[2]} text-ink`,
  3: `${CLOSENESS_BACKGROUNDS[3]} text-ink`,
  4: `${CLOSENESS_BACKGROUNDS[4]} text-white`,
}
