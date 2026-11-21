/**
 * The JSON value the browser stores under the key, or undefined when it's
 * missing, unreadable, or the browser blocks storage
 */
export const readStoredJson = (key: string): unknown => {
  try {
    const stored = localStorage.getItem(key)
    return stored === null ? undefined : (JSON.parse(stored) as unknown)
  } catch {
    return undefined
  }
}

export const storeJson = (key: string, value: unknown): void => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // The game still works without storage, and forgets on reload
  }
}
