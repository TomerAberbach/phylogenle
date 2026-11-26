import { useCallback, useEffect, useState } from 'react'
import { href } from 'react-router'
import type { GuessName } from '../game/game.ts'

/** Every name players can type, and whether they've loaded */
export type GuessNames = {
  /** Empty until loaded */
  names: GuessName[]
  status: `loading` | `loaded` | `failed`
  /** Loads the names again after a failure */
  retry: () => void
}

/** Loads the names players can type, trying again a few times on failure */
export const useGuessNames = (): GuessNames => {
  const [state, setState] = useState<Pick<GuessNames, `names` | `status`>>({
    names: [],
    status: `loading`,
  })
  const load = useCallback(() => {
    loadGuessNames().then(
      names => {
        setState({ names, status: `loaded` })
      },
      () => {
        setState({ names: [], status: `failed` })
      },
    )
  }, [])
  useEffect(load, [load])
  const retry = useCallback(() => {
    setState({ names: [], status: `loading` })
    load()
  }, [load])
  return { ...state, retry }
}

const loadGuessNames = (): Promise<GuessName[]> => {
  guessNames ??= fetchWithRetries().catch((error: unknown) => {
    guessNames = undefined
    throw error
  })
  return guessNames
}

/**
 * The names change only with the game's data, so one fetch serves every
 * Puzzle the player opens. After a failure, the next load fetches again
 */
let guessNames: Promise<GuessName[]> | undefined

const fetchWithRetries = async (): Promise<GuessName[]> => {
  for (const delay of RETRY_DELAYS) {
    try {
      return await fetchGuessNames()
    } catch {
      await new Promise(resolve => {
        setTimeout(resolve, delay)
      })
    }
  }
  return fetchGuessNames()
}

/** How long to wait before each retry, in milliseconds */
const RETRY_DELAYS = [1000, 3000]

const fetchGuessNames = async (): Promise<GuessName[]> => {
  const response = await fetch(href(`/api/names`))
  if (!response.ok) {
    throw new Response(null, { status: response.status })
  }
  return (await response.json()) as GuessName[]
}
