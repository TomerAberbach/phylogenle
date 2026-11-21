export const isTimeScale = (value: unknown): value is TimeScale =>
  value === `zoomed` || value === `true`

/**
 * The Chronogram's time axis: `zoomed` for Geological zoom, `true` for True
 * scale
 */
export type TimeScale = `zoomed` | `true`
