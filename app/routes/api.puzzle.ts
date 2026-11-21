import type { Route } from './+types/api.puzzle.ts'
import { viewServedPuzzle } from '~/game/game.server.ts'
import { isMode } from '~/puzzle/mode.ts'
import { parsePuzzleNumber } from '~/puzzle/puzzles.ts'

/**
 * Places a Puzzle's Guesses, listed by OTT in `?guesses=1,2,3`, in Hard mode
 * with `?mode=hard`. A Puzzle later than anyone's today isn't served, so its
 * Answer stays hidden
 */
export const loader = ({ params, request }: Route.LoaderArgs): Response => {
  const puzzle = parsePuzzleNumber(params.puzzle)
  const { searchParams } = new URL(request.url)
  const guesses = (searchParams.get(`guesses`) ?? ``).split(`,`).map(Number)
  const mode = searchParams.get(`mode`)
  const view =
    puzzle === null
      ? null
      : viewServedPuzzle(puzzle, guesses, isMode(mode) ? mode : `default`)
  // A shared cache could otherwise serve one player's solved view to another
  return view === null
    ? new Response(null, { status: 404 })
    : Response.json(view, { headers: { 'cache-control': `no-store` } })
}
