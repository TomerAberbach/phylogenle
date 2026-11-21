/** Puzzles to schedule after the kept ones, about ten years */
const PUZZLES_AHEAD = 3650

/**
 * Keeps the Answers of Puzzles that may have been played, then schedules the
 * pool for years ahead. The first pass puts Answers never scheduled first,
 * then those scheduled longest ago. Each later pass is in its own random order
 */
export const scheduleAnswers = ({
  pool,
  previous,
  keepThrough,
  isGuessable,
  randomInt,
}: {
  pool: number[]
  previous: number[]
  /** The last Puzzle whose Answer the previous schedule keeps */
  keepThrough: number
  isGuessable: (ott: number) => boolean
  /** Cryptographically random */
  randomInt: (max: number) => number
}): number[] => {
  const kept = keepPlayedAnswers(previous, keepThrough)
  const lost = new Set(kept.filter(ott => !isGuessable(ott)))
  if (lost.size > 0) {
    throw new Error(
      `Puzzles that may have been played have Answers that left the Guess pool, with OTTs ${[...lost].join(`, `)}. Accept them again`,
    )
  }
  const sorted = pool.toSorted((first, second) => first - second)
  const lastScheduled = new Map(kept.map((ott, index) => [ott, index]))
  const schedule = [
    ...kept,
    ...shuffle(sorted, randomInt).toSorted(
      (first, second) =>
        (lastScheduled.get(first) ?? -1) - (lastScheduled.get(second) ?? -1),
    ),
  ]
  while (pool.length > 0 && schedule.length < kept.length + PUZZLES_AHEAD) {
    schedule.push(...shuffle(sorted, randomInt))
  }
  return schedule
}

/**
 * The Answers of Puzzles 1 to `keepThrough`, wrapping around the previous
 * schedule as the game does
 */
const keepPlayedAnswers = (previous: number[], keepThrough: number) =>
  previous.length === 0
    ? []
    : Array.from(
        { length: keepThrough },
        (_, index) => previous[index % previous.length]!,
      )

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
