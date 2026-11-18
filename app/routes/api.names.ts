import { loadGuessNamesJson } from '~/game.server.ts'

// Every name players can type. It changes only when the game's data does
export const loader = (): Response =>
  new Response(loadGuessNamesJson(), {
    headers: {
      'content-type': `application/json`,
      'cache-control': `public, max-age=3600`,
    },
  })
