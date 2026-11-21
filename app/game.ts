import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { computeDepths, findCommonAncestor, indexNodesByOtt } from './tree.ts'
import type { GameTree } from './tree.ts'

/** What the pipeline writes, encrypted, to data/game/game.json.enc */
export type GameData = {
  tree: GameTree
  /** Each named Clade's other names, which players may type */
  aliases: [ott: number, aliases: string[]][]
  /** Each Answer in the schedule, sorted by OTT */
  answers: { ott: number; photo: Photo | null }[]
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
      answer: { ott: number; name: string; photo: Photo | null }
    }
)

/** A name a player can type, and the Clade it means */
export type GuessName = [name: string, ott: number]

export type Game = {
  viewPuzzle: (puzzle: number, guessOtts: number[]) => PuzzleView
  /** Every name players can type, sorted alphabetically */
  guessNames: GuessName[]
}

export const createGame = (data: GameData): Game => {
  const { tree } = data
  const depths = computeDepths(tree)
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const schedule = resolveSchedule(data, nodesByOtt)

  /**
   * Places the Guesses that name a Clade in the pool, in order, skipping
   * repeats and anything after the Guess that solves the Puzzle
   */
  const viewPuzzle = (puzzle: number, guessOtts: number[]): PuzzleView => {
    const answer = schedule[(puzzle - 1) % schedule.length]!
    const { missNodes, isSolved } = placeGuesses(
      guessOtts,
      nodesByOtt,
      answer.node,
    )
    const view = {
      puzzle,
      misses: missNodes.map(node => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        splitAge:
          tree.ages[findCommonAncestor(tree, depths, node, answer.node)]!,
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
            photo: answer.photo,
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

type ScheduledAnswer = { node: number; photo: Photo | null }

/**
 * Each scheduled Answer's node and photo, checked once so a bad data file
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
    answers.map(({ ott, photo }): [number, ScheduledAnswer] => {
      const node = nodesByOtt.get(ott)
      if (node === undefined) {
        throw new Error(`The Game tree lacks the Answer with OTT ${ott}`)
      }
      return [ott, { node, photo }]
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

const placeGuesses = (
  guessOtts: number[],
  nodesByOtt: ReadonlyMap<number, number>,
  answerNode: number,
): { missNodes: number[]; isSolved: boolean } => {
  const missNodes: number[] = []
  for (const ott of new Set(guessOtts)) {
    const node = nodesByOtt.get(ott)
    if (node === answerNode) {
      return { missNodes, isSolved: true }
    }
    if (node !== undefined) {
      missNodes.push(node)
    }
  }
  return { missNodes, isSolved: false }
}
