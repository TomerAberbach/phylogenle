/**
 * An inline script for the top of `<head>`, which runs before the page paints.
 * When the `tz` cookie differs from the browser's time zone, it writes the
 * cookie, and reloads when the page was rendered for another day than the
 * player's today, so the player never sees another day's Puzzle. It reloads
 * only once the cookie is written, so a browser that refuses cookies doesn't
 * reload forever. A constant, since the content security policy allows it by
 * its hash, so it's in `server/`, which the server loads as source while
 * running
 */
export const TIME_ZONE_SCRIPT = String.raw`(() => {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    const value = encodeURIComponent(zone)
    const stored = /(?:^|;\s*)tz=([^;]*)/u.exec(document.cookie)
    if (stored?.[1] === value) return
    const rendered = stored ? decodeURIComponent(stored[1]) : 'UTC'
    document.cookie = 'tz=' + value + '; path=/; max-age=31536000; samesite=lax' + (location.protocol === 'https:' ? '; secure' : '')
    const today = timeZone => new Intl.DateTimeFormat('en-CA', { timeZone }).format()
    if (document.cookie.includes('tz=' + value) && today(rendered) !== today(zone)) location.reload()
  } catch {}
})()`
