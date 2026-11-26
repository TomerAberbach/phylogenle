/** True only under `pnpm dev`, which serves the app through Vite */
export const IS_DEVELOPMENT = process.env.NODE_ENV === `development`

/** The origin players visit */
export const APP_URL = process.env.APP_URL ?? `http://localhost:3000`

/**
 * The server listens over plain HTTP, so an HTTPS app URL means a proxy ends
 * TLS in front of it
 */
export const IS_SERVED_OVER_HTTPS = APP_URL.startsWith(`https:`)
