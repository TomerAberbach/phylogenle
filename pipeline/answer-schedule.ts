/**
 * Keeps the Answers of Puzzles that may have been played, but those it must
 * replace, then schedules the
 * pool for years ahead. The first pass puts Answers never scheduled first,
 * then those scheduled longest ago. Each later pass is in its own random order
 */
export const scheduleAnswers = ({
  pool,
  previous,
  keepThrough,
  servedThrough,
  mustReplace,
  isGuessable,
  randomInt,
}: {
  pool: number[]
  previous: number[]
  /** The last Puzzle whose Answer the previous schedule keeps */
  keepThrough: number
  /**
   * The last Puzzle that may be served before the schedule deploys. After it,
   * kept Answers can be replaced
   */
  servedThrough: number
  mustReplace: (ott: number) => boolean
  isGuessable: (ott: number) => boolean
  /** Cryptographically random */
  randomInt: (max: number) => number
}): number[] => {
  // The Answers of Puzzles 1 to `keepThrough`
  const kept = previous.slice(0, keepThrough)
  const lost = new Set(kept.filter(ott => !isGuessable(ott)))
  if (lost.size > 0) {
    throw new Error(
      `Puzzles that may have been played have Answers that left the Guess pool, with OTTs ${[...lost].join(`, `)}. Accept them again`,
    )
  }
  const sorted = pool.toSorted((first, second) => first - second)
  const lastScheduled = new Map(kept.map((ott, index) => [ott, index]))
  const firstPass = shuffle(sorted, randomInt).toSorted(
    (first, second) =>
      (lastScheduled.get(first) ?? -1) - (lastScheduled.get(second) ?? -1),
  )
  const schedule = kept.map((ott, index) =>
    index >= servedThrough && mustReplace(ott)
      ? (firstPass.shift() ?? ott)
      : ott,
  )
  schedule.push(...firstPass)
  while (pool.length > 0 && schedule.length < kept.length + PUZZLES_AHEAD) {
    schedule.push(...shuffle(sorted, randomInt))
  }
  return schedule
}

/** A Fisher–Yates shuffle */
const shuffle = <T>(
  values: readonly T[],
  randomInt: (max: number) => number,
): T[] => {
  const shuffled = [...values]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = randomInt(index + 1)
    const value = shuffled[index]!
    shuffled[index] = shuffled[other]!
    shuffled[other] = value
  }
  return shuffled
}

/** Puzzles to schedule after the kept ones, about ten years */
const PUZZLES_AHEAD = 3650
