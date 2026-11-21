/**
 * The Miss with the youngest Split age. Of a tie, a Miss inside the Answer
 * wins, and then the earliest. Throws on no Misses
 */
export const findClosestMiss = <
  M extends { splitAge: number; isInsideAnswer: boolean },
>(
  misses: readonly M[],
): M =>
  misses.reduce((best, miss) =>
    miss.splitAge < best.splitAge ||
    (miss.splitAge === best.splitAge &&
      miss.isInsideAnswer &&
      !best.isInsideAnswer)
      ? miss
      : best,
  )

export const closenessOf = (splitAge: number): Closeness => {
  const level = CLOSENESS_FLOORS.findIndex(floor => splitAge >= floor)
  return (level === -1 ? 4 : level) as Closeness
}

/**
 * The youngest Split age, in Mya, of each level from 0 to 3. Younger splits
 * are closeness 4
 */
export const CLOSENESS_FLOORS = [1000, 400, 200, 100] as const

/** A level of Split age, from 0 (distant) to 4 (close) */
export type Closeness = 0 | 1 | 2 | 3 | 4
