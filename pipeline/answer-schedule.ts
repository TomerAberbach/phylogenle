/**
 * Keeps the Answers of Puzzles that may have been played, but those it must
 * replace, then schedules the pool for years ahead. The first pass puts Answers
 * never scheduled first, then those scheduled longest ago. Each later pass is
 * in its own random order. Every pass spreads plants evenly among the other
 * Answers, so the first pass ranks plants and other Answers separately
 */
export const scheduleAnswers = ({
  pool,
  previous,
  keepThrough,
  servedThrough,
  mustReplace,
  isGuessable,
  isPlant,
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
  isPlant: (ott: number) => boolean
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
  const takeReplacement = (replaced: number): number | undefined => {
    // A plant replaces a plant, so the kept Answers stay as spread as they
    // were, unless that would repeat an Answer while others were never scheduled
    const sameKind = firstPass.findIndex(
      ott => !lastScheduled.has(ott) && isPlant(ott) === isPlant(replaced),
    )
    return firstPass.splice(sameKind === -1 ? 0 : sameKind, 1)[0]
  }
  const schedule = kept.map((ott, index) =>
    index >= servedThrough && mustReplace(ott)
      ? (takeReplacement(ott) ?? ott)
      : ott,
  )
  schedule.push(...spreadPlants(firstPass, isPlant, randomInt))
  while (pool.length > 0 && schedule.length < kept.length + PUZZLES_AHEAD) {
    schedule.push(
      ...spreadPlants(shuffle(sorted, randomInt), isPlant, randomInt),
    )
  }
  return schedule
}

/**
 * Spreads the plants evenly among the other Answers, each group in the order
 * given. No two plants are adjacent unless they outnumber the others
 */
const spreadPlants = (
  otts: readonly number[],
  isPlant: (ott: number) => boolean,
  randomInt: (max: number) => number,
): number[] => {
  const plants = otts.filter(isPlant)
  const others = otts.filter(ott => !isPlant(ott))
  if (plants.length === 0) {
    return others
  }
  return plants.flatMap((plant, index) => {
    const share = others.slice(
      Math.floor((index * others.length) / plants.length),
      Math.floor(((index + 1) * others.length) / plants.length),
    )
    // A random place in the share, so the days of plants don't form a fixed
    // pattern. Never the first, so no plant follows the previous share's
    const othersBefore = 1 + randomInt(Math.max(share.length, 1))
    return [
      ...share.slice(0, othersBefore),
      plant,
      ...share.slice(othersBefore),
    ]
  })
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
