import { loadGame } from '~/game.server.ts'

// Every name players can type, for suggestions as they type. It changes only
// when the game's data does
export const loader = (): Response =>
  Response.json(loadGame().listGuessNames(), {
    headers: { 'cache-control': `public, max-age=3600` },
  })
