import type { RequestHandler } from 'express'

/** Logs each request without its query string or the client's IP address */
export const logRequests: RequestHandler = (req, res, next) => {
  const start = performance.now()
  // `close` also fires when the client disconnects before the response ends
  res.on(`close`, () => {
    const duration = Math.round(performance.now() - start)
    console.log(`${req.method} ${req.path} ${res.statusCode} ${duration}ms`)
  })
  next()
}
