/** A level of Split age, from 0 (distant) to 4 (close) */
export type Closeness = 0 | 1 | 2 | 3 | 4

/**
 * The youngest Split age, in Mya, of each level from 0 to 3. Younger splits
 * are closeness 4
 */
export const CLOSENESS_FLOORS = [1000, 400, 200, 100] as const

export const closenessOf = (splitAge: number): Closeness => {
  const level = CLOSENESS_FLOORS.findIndex(floor => splitAge >= floor)
  return (level === -1 ? 4 : level) as Closeness
}
