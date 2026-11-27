import { useEffect, useState } from 'react'
import { href } from 'react-router'
import type { ExplanationView } from '../game/game.ts'
import { fetchJson } from './fetch-json.ts'

/** A Clade's Explanation, once loaded */
type LoadedExplanation =
  | { status: `loading` }
  | { status: `loaded`; view: ExplanationView }
  | {
      status: `failed`
      /** Loads it again */
      retry: () => void
    }

/** Loads the Explanation of the Clade the component mounts with */
export const useExplanation = (ott: number): LoadedExplanation => {
  const [explanation, setExplanation] = useState<LoadedExplanation>(() => {
    const view = loadedExplanations.get(ott)
    return view ? { status: `loaded`, view } : LOADING
  })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    loadExplanation(ott).then(
      view => {
        setExplanation({ status: `loaded`, view })
      },
      () => {
        setExplanation({
          status: `failed`,
          retry: () => {
            setExplanation(LOADING)
            setAttempt(attempt + 1)
          },
        })
      },
    )
  }, [ott, attempt])
  return explanation
}

/** The state before the Explanation loads */
const LOADING: LoadedExplanation = { status: `loading` }

/** A Clade's Explanation, fetched once unless the fetch fails */
const loadExplanation = (ott: number): Promise<ExplanationView> => {
  const loading = explanations.get(ott)
  if (loading) {
    return loading
  }
  const fetched = fetchJson<ExplanationView>(
    href(`/api/clades/:ott`, { ott: String(ott) }),
  )
  explanations.set(ott, fetched)
  fetched.then(
    view => {
      loadedExplanations.set(ott, view)
    },
    () => {
      explanations.delete(ott)
    },
  )
  return fetched
}

const explanations = new Map<number, Promise<ExplanationView>>()

/** Those that have loaded, so they show in full on the first render */
const loadedExplanations = new Map<number, ExplanationView>()

/**
 * Each Clade's short text, by OTT, or an empty map until it loads. A failure
 * leaves it empty, since chips work without it
 */
export const useShortTexts = (): ReadonlyMap<number, string> => {
  const [shortTexts, setShortTexts] =
    useState<ReadonlyMap<number, string>>(NO_SHORT_TEXTS)
  useEffect(() => {
    loadedShortTexts ??= fetchJson<[number, string][]>(
      href(`/api/short-texts`),
    ).then(entries => new Map(entries))
    loadedShortTexts.then(setShortTexts, () => {
      loadedShortTexts = undefined
    })
  }, [])
  return shortTexts
}

const NO_SHORT_TEXTS: ReadonlyMap<number, string> = new Map()

let loadedShortTexts: Promise<ReadonlyMap<number, string>> | undefined
