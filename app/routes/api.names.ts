import type { Route } from './+types/api.names.ts'
import { loadGuessNamesJson } from '~/game/game.server.ts'
import { respondWithSerializedJson } from '~/game/serialized-json.server.ts'

/** Every name players can type */
export const loader = ({ request }: Route.LoaderArgs): Response =>
  respondWithSerializedJson(request, loadGuessNamesJson())
