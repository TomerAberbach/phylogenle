import type { Route } from './+types/api.puzzle.ts'
import { loadGame } from '~/game.server.ts'
import { newestPuzzleNumber, parsePuzzleNumber } from '~/puzzles.ts'

/**
 * More than a player makes, and few enough that a script must spend many
 * requests to try the whole Guess pool
 */
const MAX_GUESSES = 100

/**
 * Places a Puzzle's Guesses, listed by OTT in `?guesses=1,2,3`, in Hard mode
 * with `?mode=hard`. A Puzzle later than anyone's today isn't served, so its
 * Answer stays hidden
 */
export const loader = ({ params, request }: Route.LoaderArgs): Response => {
  const puzzle = parsePuzzleNumber(params.puzzle)
  if (puzzle === null || puzzle > newestPuzzleNumber(new Date())) {
    return new Response(null, { status: 404 })
  }
  const { searchParams } = new URL(request.url)
  const guesses = (searchParams.get(`guesses`) ?? ``)
    .split(`,`)
    .slice(0, MAX_GUESSES)
    .map(Number)
    .filter(ott => Number.isSafeInteger(ott) && ott > 0)
  // A shared cache could otherwise serve one player's solved view to another
  return Response.json(
    loadGame().viewPuzzle(
      puzzle,
      guesses,
      searchParams.get(`mode`) === `hard` ? `hard` : `default`,
    ),
    {
      headers: { 'cache-control': `no-store` },
    },
  )
}
