import type { Route } from './+types/api.names.ts'
import { loadGuessNamesJson } from '~/game/game.server.ts'

/**
 * Cacheable, since the names change only with the game's data. Sent gzipped
 * when the client accepts it, so no request compresses them again
 */
export const loader = ({ request }: Route.LoaderArgs): Response => {
  const { plain, gzipped } = loadGuessNamesJson()
  const headers = {
    'content-type': `application/json`,
    'cache-control': `public, max-age=3600`,
    vary: `accept-encoding`,
  }
  return /\bgzip\b/u.test(request.headers.get(`accept-encoding`) ?? ``)
    ? new Response(gzipped, {
        headers: { ...headers, 'content-encoding': `gzip` },
      })
    : new Response(plain, { headers })
}
