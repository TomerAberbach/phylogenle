import type { RequestHandler } from 'express'
import { rateLimit } from 'express-rate-limit'

/**
 * Counts requests per IP address in memory, grouping IPv6 addresses by /56
 * network. A request whose client disconnected has no IP address, so it skips
 * the count instead of making the limiter throw
 */
export const limitRequestsPerIp = (): RequestHandler =>
  rateLimit({
    windowMs: 60_000,
    limit: LIMIT_PER_MINUTE,
    standardHeaders: `draft-8`,
    legacyHeaders: false,
    skip: request => request.ip === undefined,
  })

/** Requests an IP address may make per minute */
const LIMIT_PER_MINUTE = 1000
