import { loadGame } from '~/game/game.server.ts'

/**
 * Loads the game's data, so a deploy with a missing key or a broken data file
 * fails its health checks
 */
export const loader = (): Response => {
  loadGame()
  return Response.json({ status: `up` })
}
