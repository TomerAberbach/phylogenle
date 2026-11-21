import type { Route } from './+types/api.puzzle.ts'
import { loadGame } from '~/game/game.server.ts'
import { isMode } from '~/puzzle/mode.ts'
import { newestPuzzleNumber, parsePuzzleNumber } from '~/puzzle/puzzles.ts'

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
  const guesses = (searchParams.get(`guesses`) ?? ``).split(`,`).map(Number)
  const mode = searchParams.get(`mode`)
  // A shared cache could otherwise serve one player's solved view to another
  return Response.json(
    loadGame().viewPuzzle(puzzle, guesses, isMode(mode) ? mode : `default`),
    {
      headers: { 'cache-control': `no-store` },
    },
  )
}
