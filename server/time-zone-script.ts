/**
 * An inline script for the top of `<head>`, which runs before the page paints.
 * When the `tz` cookie differs from the browser's time zone, it writes the
 * cookie, and reloads when the page was rendered for another day than the
 * player's today, so the player never sees another day's Puzzle. It reloads
 * only once the cookie is written, so a browser that refuses cookies doesn't
 * reload forever. A constant, since the content security policy allows it by
 * its hash, so it's in `server/`, which the server loads as source while
 * running. A stored time zone the browser can't read counts as UTC, as it does
 * on the server
 */
export const TIME_ZONE_SCRIPT = String.raw`(() => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const value = encodeURIComponent(zone)
    const stored = /(?:^|;\s*)tz=([^;]*)/u.exec(document.cookie)
    if (stored?.[1] === value) return
    document.cookie = 'tz=' + value + '; path=/; max-age=31536000; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '')
    const today = timeZone => new Intl.DateTimeFormat('en-CA', { timeZone }).format()
    let rendered = today('UTC')
    try {
      if (stored) rendered = today(decodeURIComponent(stored[1]))
    } catch {}
    if (document.cookie.includes('tz=' + value) && rendered !== today(zone)) location.reload()
  } catch {}
})()`
