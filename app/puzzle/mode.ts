export const isMode = (value: unknown): value is Mode =>
  value === `default` || value === `hard`

/** Whether Hard mode is on for a Puzzle, which hides the Answer facts */
export type Mode = `default` | `hard`
