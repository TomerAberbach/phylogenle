import { formatMya } from './format.ts'

// The Share text: the Puzzle number, the guess count, and the closest Split
// age so far after each Guess that got closer, ending with a check once solved
export const writeShareText = ({
  puzzle,
  splitAges,
  isSolved,
}: {
  puzzle: number
  splitAges: number[]
  isSolved: boolean
}): string => {
  const wrongAges = isSolved ? splitAges.slice(0, -1) : splitAges
  const closest: number[] = []
  for (const age of wrongAges) {
    if (closest.length === 0 || age < closest.at(-1)!) {
      closest.push(age)
    }
  }
  const steps = [...closest.map(formatMya), ...(isSolved ? [`✅`] : [])]
  const count = splitAges.length
  return `Phylogenle #${puzzle} · ${count} ${count === 1 ? `guess` : `guesses`}\n${steps.join(` → `)}`
}
