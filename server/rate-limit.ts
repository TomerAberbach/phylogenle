import type { RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'

// Counts requests per IP address in memory, grouping IPv6 addresses by /56
// network. A request whose client disconnected has no IP address, and the
// limiter would throw keying it, so it skips the count
export const limitRequestsPerIp = (limitPerMinute: number): RequestHandler =>
  rateLimit({
    windowMs: 60_000,
    limit: limitPerMinute,
    standardHeaders: `draft-8`,
    legacyHeaders: false,
    skip: request => request.ip === undefined,
  })
