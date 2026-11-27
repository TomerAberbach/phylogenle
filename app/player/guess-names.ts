import { useEffect, useState } from 'react'
import { href } from 'react-router'
import type { GuessName } from '../game/game.ts'
import { fetchJson, ResponseError } from './fetch-json.ts'

/** Every name players can type, once loaded */
export type GuessNames =
  | { status: `loading` }
  | { status: `loaded`; names: GuessName[] }
  | {
      status: `failed`
      /** Loads the names again */
      retry: () => void
    }

/** Loads the names players can type, trying again a few times on failure */
export const useGuessNames = (): GuessNames => {
  const [guessNames, setGuessNames] = useState<GuessNames>(LOADING)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    loadGuessNames().then(
      names => {
        setGuessNames({ status: `loaded`, names })
      },
      () => {
        setGuessNames({
          status: `failed`,
          retry: () => {
            setGuessNames(LOADING)
            setAttempt(attempt + 1)
          },
        })
      },
    )
  }, [attempt])
  return guessNames
}

/** The state before the names load */
const LOADING: GuessNames = { status: `loading` }

/** The names, fetched once however often it's called, unless the fetch fails */
const loadGuessNames = (): Promise<GuessName[]> => {
  loadedNames ??= fetchNamesWithRetries().catch((error: unknown) => {
    loadedNames = undefined
    throw error
  })
  return loadedNames
}

/**
 * The names change only with the game's data, so one fetch serves every
 * Puzzle the player opens. After a failure, the next load fetches again
 */
let loadedNames: Promise<GuessName[]> | undefined

/** Fetches the names, again after each delay unless a retry can't help */
const fetchNamesWithRetries = async (): Promise<GuessName[]> => {
  for (const delay of RETRY_DELAYS) {
    try {
      return await fetchNames()
    } catch (error) {
      if (error instanceof ResponseError && error.status < 500) {
        throw error
      }
      await new Promise(resolve => {
        setTimeout(resolve, delay)
      })
    }
  }
  return fetchNames()
}

/** How long to wait before each retry, in milliseconds */
const RETRY_DELAYS = [1000, 3000]

const fetchNames = (): Promise<GuessName[]> =>
  fetchJson<GuessName[]>(href(`/api/names`))
