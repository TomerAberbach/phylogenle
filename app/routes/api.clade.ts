import type { Route } from './+types/api.clade.ts'
import { loadGame } from '~/game/game.server.ts'

/**
 * A Clade's Explanation. Cacheable, since it's the same on every Puzzle and
 * changes only with the game's data
 */
export const loader = ({ params }: Route.LoaderArgs): Response => {
  const explanation = loadGame().explain(Number(params.ott))
  return explanation === null
    ? new Response(null, { status: 404 })
    : Response.json(explanation, {
        headers: { 'cache-control': `public, max-age=3600` },
      })
}
