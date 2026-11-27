import type { Route } from './+types/api.short-texts.ts'
import { loadShortTextsJson } from '~/game/game.server.ts'
import { respondWithSerializedJson } from '~/game/serialized-json.server.ts'

/** Every Clade's short text */
export const loader = ({ request }: Route.LoaderArgs): Response =>
  respondWithSerializedJson(request, loadShortTextsJson())
