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
  const closest: number[] = []
  for (const age of missAges) {
    if (closest.length === 0 || age < closest.at(-1)!) {
      closest.push(age)
    }
  }
  const steps = [...closest.map(formatMya), `✅`]
  const title = [
    `Phylogenle #${puzzle}`,
    formatGuessCount(missAges.length + 1),
    ...(mode === `hard` ? [`hard mode`] : []),
  ].join(` · `)
  return `${title}\n${steps.join(` → `)}`
}

export const formatGuessCount = (count: number): string =>
  `${count} ${count === 1 ? `guess` : `guesses`}`
