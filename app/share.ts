import { formatMya } from './format.ts'

// The Share text: the Puzzle number, the guess count, and the closest Split
// age so far after each missed Guess that got closer, ending with a check
// once solved
export const writeShareText = ({
  puzzle,
  missAges,
  isSolved,
}: {
  puzzle: number
  missAges: number[]
  isSolved: boolean
}): string => {
  const closest: number[] = []
  for (const age of missAges) {
    if (closest.length === 0 || age < closest.at(-1)!) {
      closest.push(age)
    }
  }
  const steps = [...closest.map(formatMya), ...(isSolved ? [`✅`] : [])]
  return `Phylogenle #${puzzle} · ${formatGuessCount(missAges.length + (isSolved ? 1 : 0))}\n${steps.join(` → `)}`
}

export const formatGuessCount = (count: number): string =>
  `${count} ${count === 1 ? `guess` : `guesses`}`
