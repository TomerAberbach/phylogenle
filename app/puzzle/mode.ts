export const isMode = (value: unknown): value is Mode =>
  value === `default` || value === `hard`

/**
 * Whether Hard mode is on for a Puzzle. Without it, a Guess counts only when
 * it's closer than every earlier Miss
 */
export type Mode = `default` | `hard`
