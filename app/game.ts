import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { writeThumbnailUrl } from './commons.ts'
import { computeDepths, findCommonAncestor, indexNodesByOtt } from './tree.ts'
import type { GameTree } from './tree.ts'

/** What the pipeline writes, encrypted, to data/game/game.json.enc */
export type GameData = {
  tree: GameTree
  /** Each named Clade's other names, which players may type */
  aliases: [ott: number, aliases: string[]][]
  /** Each Answer in the schedule, sorted by OTT */
  answers: ({ ott: number } & AnswerDetails)[]
  /**
   * Each Puzzle's Answer by OTT: Puzzle n's is entry n - 1, wrapping around.
   * The pipeline writes years of Puzzles ahead, in a random order, and keeps
   * the Answers of Puzzles that may have been played
   */
  schedule: number[]
}

/**
 * A Wikimedia Commons file showing an Answer, or one of its members, by name,
 * when the Answer has no photo of its own
 */
export type Photo = { file: string; member: string | null }

/** What the solved Puzzle shows about its Answer besides its name */
export type AnswerDetails = {
  photo: Photo | null
  /** The English Wikipedia article's title, with underscores, or an empty string */
  article: string
  /** The scientific name, or an empty string for a clade without one */
  taxonName: string
  /** Wikidata's rank, such as `tribe`, or an empty string */
  rank: string
}

/** An Answer's details as the solved Puzzle shows them */
export type AnswerView = Omit<AnswerDetails, `photo`> & {
  photo: (Photo & { thumbnailUrl: string }) | null
}

type PlacedMiss = { ott: number; name: string; splitAge: number }

export type PuzzleView = {
  puzzle: number
  /** The Guesses that aren't the Answer, in the order the player made them */
  misses: PlacedMiss[]
  chronogram: Chronogram
} & (
  | { status: `playing` }
  | {
      status: `solved`
      answer: { ott: number; name: string } & AnswerView
    }
)

/** A name a player can type, and the Clade it means */
export type GuessName = [name: string, ott: number]

/**
 * Whether Hard mode is on for a Puzzle. Without it, a Guess counts only when
 * it's closer than every earlier Miss
 */
export type Mode = `default` | `hard`

export type Game = {
  viewPuzzle: (puzzle: number, guessOtts: number[], mode: Mode) => PuzzleView
  /** Every name players can type, sorted alphabetically */
  guessNames: GuessName[]
}

export const createGame = (data: GameData): Game => {
  const { tree } = data
  const depths = computeDepths(tree)
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const schedule = resolveSchedule(data, nodesByOtt)

  /**
   * Places the Guesses that name a Clade in the pool, in order. It skips
   * repeats, Refused guesses, and anything after the Guess that solves the
   * Puzzle
   */
  const viewPuzzle = (
    puzzle: number,
    guessOtts: number[],
    mode: Mode,
  ): PuzzleView => {
    const answer = schedule[(puzzle - 1) % schedule.length]!
    const splitAgeOf = (node: number): number =>
      tree.ages[findCommonAncestor(tree, depths, node, answer.node)]!
    const { missNodes, isSolved } = placeGuesses({
      guessOtts,
      nodesByOtt,
      answerNode: answer.node,
      splitAgeOf,
      mode,
    })
    const view = {
      puzzle,
      misses: missNodes.map(node => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        splitAge: splitAgeOf(node),
      })),
      chronogram: buildChronogram({ tree, missNodes, answerNode: answer.node }),
    }
    return isSolved
      ? {
          ...view,
          status: `solved`,
          answer: {
            ott: tree.otts[answer.node]!,
            name: tree.names[answer.node]!,
            ...answer.details,
          },
        }
      : { ...view, status: `playing` }
  }

  const guessNames: GuessName[] = []
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      guessNames.push([tree.names[node]!, ott])
    }
  }
  for (const [ott, aliases] of data.aliases) {
    guessNames.push(...aliases.map((alias): GuessName => [alias, ott]))
  }
  guessNames.sort(([first], [second]) => first.localeCompare(second))

  return { viewPuzzle, guessNames }
}

type ScheduledAnswer = { node: number; details: AnswerView }

/**
 * Each scheduled Answer's node and details, checked once so a bad data file
 * fails at load and not on the day of the Puzzle that needs it
 */
const resolveSchedule = (
  { schedule, answers }: GameData,
  nodesByOtt: ReadonlyMap<number, number>,
): ScheduledAnswer[] => {
  if (schedule.length === 0) {
    throw new Error(`The Answer schedule is empty`)
  }
  const resolved = new Map(
    answers.map(({ ott, photo, ...details }): [number, ScheduledAnswer] => {
      const node = nodesByOtt.get(ott)
      if (node === undefined) {
        throw new Error(`The Game tree lacks the Answer with OTT ${ott}`)
      }
      return [
        ott,
        {
          node,
          details: {
            ...details,
            photo: photo && {
              ...photo,
              thumbnailUrl: writeThumbnailUrl(photo.file),
            },
          },
        },
      ]
    }),
  )
  return schedule.map(ott => {
    const answer = resolved.get(ott)
    if (!answer) {
      throw new Error(`The schedule's Answer OTT ${ott} has no entry`)
    }
    return answer
  })
}

const placeGuesses = ({
  guessOtts,
  nodesByOtt,
  answerNode,
  splitAgeOf,
  mode,
}: {
  guessOtts: number[]
  nodesByOtt: ReadonlyMap<number, number>
  answerNode: number
  splitAgeOf: (node: number) => number
  mode: Mode
}): { missNodes: number[]; isSolved: boolean } => {
  const missNodes: number[] = []
  let closestAge = Infinity
  for (const ott of new Set(guessOtts)) {
    const node = nodesByOtt.get(ott)
    if (node === answerNode) {
      return { missNodes, isSolved: true }
    }
    if (node === undefined) {
      continue
    }
    const splitAge = splitAgeOf(node)
    if (mode === `hard` || splitAge < closestAge) {
      missNodes.push(node)
      closestAge = Math.min(closestAge, splitAge)
    }
  }
  return { missNodes, isSolved: false }
}
