import type { RequestHandler } from 'express'
import helmet from 'helmet'
import { createNonce, readNonce } from './nonce.ts'

/** Every header but the content security policy, which only pages need */
export const setSecurityHeaders = ({
  isServedOverHttps,
}: {
  isServedOverHttps: boolean
}): RequestHandler =>
  helmet({
    contentSecurityPolicy: false,
    strictTransportSecurity: isServedOverHttps,
  })

export const setContentSecurityPolicy = ({
  isDevelopment,
  isServedOverHttps,
}: {
  isDevelopment: boolean
  isServedOverHttps: boolean
}): RequestHandler[] => [
  createNonce,
  helmet.contentSecurityPolicy({
    useDefaults: false,
    directives: {
      defaultSrc: [`'self'`],
      baseUri: [`'none'`],
      // Vite's client connects over a WebSocket in development
      connectSrc: [`'self'`, ...(isDevelopment ? [`ws:`] : [])],
      formAction: [`'self'`],
      frameAncestors: [`'none'`],
      // The solved Puzzle's photo, a thumbnail on the Commons upload host
      imgSrc: [`'self'`, `data:`, `https://upload.wikimedia.org`],
      objectSrc: [`'none'`],
      scriptSrc: [`'self'`, (_req, res) => `'nonce-${readNonce(res)}'`],
      // Vite injects styles inline in development. The hash allows the
      // <style> React Aria adds for pressable elements, which sets
      // `touch-action`. Browsers ignore 'unsafe-inline' beside a hash, so
      // development omits the hash
      styleSrc: [
        `'self'`,
        isDevelopment
          ? `'unsafe-inline'`
          : `'sha256-38RhXrc7EdReTKsOm23ZPOCUgniTUUcjky8QOOrQx6o='`,
      ],
      // React Aria positions and hides elements with style attributes. Those
      // can't run scripts, and other <style> elements stay blocked
      styleSrcAttr: [`'unsafe-inline'`],
      upgradeInsecureRequests: isServedOverHttps ? [] : null,
    },
  }),
]
