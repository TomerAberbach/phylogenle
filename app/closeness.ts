// One of five bands of Split age, from 0 (distant) to 4 (close)
export type Closeness = 0 | 1 | 2 | 3 | 4

// The youngest Split age, in Mya, of each band from 0 to 3. Younger splits
// are closeness 4
const BAND_FLOORS = [1000, 400, 200, 100] as const

export const closenessOf = (splitAge: number): Closeness => {
  const band = BAND_FLOORS.findIndex(floor => splitAge >= floor)
  return (band === -1 ? 4 : band) as Closeness
}
