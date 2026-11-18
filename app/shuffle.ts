// Mulberry32, a small seeded generator of numbers from 0 to 1
const createRandom = (seed: number) => {
  let state = seed
  return () => {
    // Wraps to 32 bits
    state = (state + 0x6d_2b_79_f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

// A Fisher–Yates shuffle that gives the same order for the same seed
export const shuffle = <T>(values: readonly T[], seed: number): T[] => {
  const random = createRandom(seed)
  const shuffled = [...values]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    const value = shuffled[index]!
    shuffled[index] = shuffled[other]!
    shuffled[other] = value
  }
  return shuffled
}
