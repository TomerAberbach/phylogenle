import { useEffect, useState } from 'react'
import { href } from 'react-router'
import type { GuessName } from '../game/game.ts'

/**
 * The names change only with the game's data, so one fetch serves every
 * Puzzle the player opens. A failed fetch is tried again on the next load
 */
let guessNames: Promise<GuessName[]> | undefined

const loadGuessNames = (): Promise<GuessName[]> => {
  guessNames ??= fetch(href(`/api/names`)).then(
    response => {
      if (!response.ok) {
        guessNames = undefined
        throw new Response(null, { status: response.status })
      }
      return response.json() as Promise<GuessName[]>
    },
    (error: unknown) => {
      guessNames = undefined
      throw error
    },
  )
  return guessNames
}

/** Every name players can type, once loaded, and an empty list until then */
export const useGuessNames = (): GuessName[] => {
  const [names, setNames] = useState<GuessName[]>([])
  useEffect(() => {
    let isCurrent = true
    loadGuessNames().then(
      loaded => {
        if (isCurrent) {
          setNames(loaded)
        }
      },
      () => {
        // Typing shows no matches, and the next load tries again
      },
    )
    return () => {
      isCurrent = false
    }
  }, [])
  return names
}
