import { formatMya } from './format.ts'

/**
 * The Share text of a solved Puzzle: the Puzzle number, the guess count, and
 * the closest Split age so far after each Miss that got closer, ending with a
 * check
 */
export const writeShareText = ({
  puzzle,
  missAges,
}: {
  puzzle: number
  missAges: number[]
}): string => {
  const closest: number[] = []
  for (const age of missAges) {
    if (closest.length === 0 || age < closest.at(-1)!) {
      closest.push(age)
    }
  }
  const steps = [...closest.map(formatMya), `✅`]
  return `Phylogenle #${puzzle} · ${formatGuessCount(missAges.length + 1)}\n${steps.join(` → `)}`
}

export const formatGuessCount = (count: number): string =>
  `${count} ${count === 1 ? `guess` : `guesses`}`
