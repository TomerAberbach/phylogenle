import { formatMya } from './format.ts'
import type { Mode } from './mode.ts'

/**
 * The Share text of a solved Puzzle: the Puzzle number, the guess count, and
 * the closest Split age so far after each Miss that got closer, ending with a
 * check. It names Hard mode, which the reader can't see
 */
export const writeShareText = ({
  puzzle,
  missAges,
  mode,
}: {
  puzzle: number
  missAges: number[]
  mode: Mode
}): string => {
  const steps = [...listCloserAges(missAges).map(formatMya), `✅`]
  const title = [
    `Phylogenle #${puzzle}`,
    formatGuessCount(missAges.length + 1),
    ...(mode === `hard` ? [`hard mode`] : []),
  ].join(` · `)
  return `${title}\n${steps.join(` → `)}`
}

/** The Split age of each Miss closer than every earlier one */
const listCloserAges = (missAges: number[]): number[] => {
  const closer: number[] = []
  for (const age of missAges) {
    if (closer.length === 0 || age < closer.at(-1)!) {
      closer.push(age)
    }
  }
  return closer
}

export const formatGuessCount = (count: number): string =>
  `${count} ${count === 1 ? `guess` : `guesses`}`
