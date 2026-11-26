import type { RequestHandler } from 'express'

/**
 * Redirects requests to the site's other hosts, such as Fly.io's, to the
 * origin. Search engines then index one copy of the site, and a player's
 * browser keeps one set of Saved puzzles
 */
export const redirectToOrigin = (origin: string): RequestHandler => {
  const { host } = new URL(origin)
  return (req, res, next) => {
    // Not `req.hostname`, which reads `X-Forwarded-Host` behind a proxy. A
    // client sending that header would be redirected forever
    if (req.headers.host === host) {
      next()
      return
    }
    res.redirect(308, `${origin}${req.originalUrl}`)
  }
}
