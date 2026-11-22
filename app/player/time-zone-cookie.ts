/**
 * The time zone the server renders the player's today in, from the `tz`
 * cookie, or UTC without it
 */
export const readTimeZoneCookie = (header: string | null): string => {
  const value = TIME_ZONE_COOKIE_PATTERN.exec(header ?? ``)?.groups?.value
  if (value === undefined) {
    return `UTC`
  }
  try {
    return decodeURIComponent(value)
  } catch {
    return `UTC`
  }
}

/** The `tz` cookie's value in a `Cookie` header */
const TIME_ZONE_COOKIE_PATTERN = /(?:^|;\s*)tz=(?<value>[^;]*)/u
