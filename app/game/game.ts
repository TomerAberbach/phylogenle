import type { Mode } from '../puzzle/mode.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { writeThumbnailUrl } from './commons.ts'
import { computeDepths, findCommonAncestor, indexNodesByOtt } from './tree.ts'
import type { GameTree } from './tree.ts'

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
    puzzle: PuzzleNumber,
    guessOtts: number[],
    mode: Mode,
  ): PuzzleView => {
    const answer = schedule[(puzzle - 1) % schedule.length]!
    const relate = (node: number): Relation => {
      const ancestor = findCommonAncestor(tree, depths, node, answer.node)
      return {
        splitAge: tree.ages[ancestor]!,
        isInsideAnswer: ancestor === answer.node,
      }
    }
    const { misses, isSolved } = placeGuesses({
      guessOtts,
      nodesByOtt,
      answerNode: answer.node,
      relate,
      mode,
    })
    const placedMisses = misses.map(
      ({ node, splitAge, isInsideAnswer }): PlacedMiss => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        splitAge,
        isInsideAnswer,
      }),
    )
    const view = {
      puzzle,
      chronogram: buildChronogram({
        tree,
        missNodes: misses.map(({ node }) => node),
        answerNode: answer.node,
      }),
    }
    if (isSolved) {
      return {
        ...view,
        status: `solved`,
        misses: placedMisses,
        answer: {
          ott: tree.otts[answer.node]!,
          name: tree.names[answer.node]!,
          ...answer.details,
        },
        mode,
      }
    }
    return hasMisses(placedMisses)
      ? { ...view, status: `playing`, misses: placedMisses }
      : { ...view, status: `new`, misses: [] }
  }

  return { viewPuzzle, guessNames: listGuessNames(data) }
}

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
  relate,
  mode,
}: {
  guessOtts: number[]
  nodesByOtt: ReadonlyMap<number, number>
  answerNode: number
  relate: (node: number) => Relation
  mode: Mode
}): { misses: ({ node: number } & Relation)[]; isSolved: boolean } => {
  const misses: ({ node: number } & Relation)[] = []
  let closestAge = Infinity
  for (const ott of new Set(guessOtts)) {
    const node = nodesByOtt.get(ott)
    if (node === answerNode) {
      return { misses, isSolved: true }
    }
    if (node === undefined) {
      continue
    }
    const relation = relate(node)
    // Every Miss inside the Answer shares the Answer's own age, so the
    // default mode counts each one, not only the first
    if (
      mode === `hard` ||
      relation.isInsideAnswer ||
      relation.splitAge < closestAge
    ) {
      misses.push({ node, ...relation })
      closestAge = Math.min(closestAge, relation.splitAge)
    }
  }
  return { misses, isSolved: false }
}

const hasMisses = (
  misses: PlacedMiss[],
): misses is [...PlacedMiss[], PlacedMiss] => misses.length > 0

/**
 * Each named Clade's Display name, then every Alias, each group sorted
 * alphabetically
 */
const listGuessNames = ({ tree, aliases }: GameData): GuessName[] => {
  const displayNames: GuessName[] = []
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      displayNames.push([tree.names[node]!, ott])
    }
  }
  const aliasNames = aliases.flatMap(([ott, cladeAliases]) =>
    cladeAliases.map((alias): GuessName => [alias, ott]),
  )
  return [...sortByName(displayNames), ...sortByName(aliasNames)]
}

const sortByName = (names: GuessName[]): GuessName[] =>
  names.sort(([first], [second]) => first.localeCompare(second))

type ScheduledAnswer = { node: number; details: AnswerView }

export type Game = {
  viewPuzzle: (
    puzzle: PuzzleNumber,
    guessOtts: number[],
    mode: Mode,
  ) => PuzzleView
  /**
   * Every name players can type: the Display names, then the Aliases, each
   * group sorted alphabetically
   */
  guessNames: GuessName[]
}

/** A Puzzle with the player's Guesses placed */
export type PuzzleView = {
  puzzle: PuzzleNumber
  chronogram: Chronogram
} & (
  | {
      /** No Guess placed yet */
      status: `new`
      misses: []
    }
  | {
      status: `playing`
      /** The Guesses that aren't the Answer, in the order the player made them */
      misses: [...PlacedMiss[], PlacedMiss]
    }
  | {
      status: `solved`
      /** The Guesses before the Answer, in the order the player made them */
      misses: PlacedMiss[]
      answer: { ott: number; name: string } & AnswerView
      /** The mode the Guesses were placed in */
      mode: Mode
    }
)

type PlacedMiss = { ott: number; name: string } & Relation

/** How a Guess's Clade relates to the Answer */
type Relation = {
  splitAge: number
  /**
   * Whether the Answer contains the Guess, so the Split age is the Answer's
   * own age
   */
  isInsideAnswer: boolean
}

/** A name a player can type, and the Clade it means */
export type GuessName = [name: string, ott: number]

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

/** An Answer's details as the solved Puzzle shows them */
export type AnswerView = Omit<AnswerDetails, `photo`> & {
  photo: (Photo & { thumbnailUrl: string }) | null
}

/** What the solved Puzzle shows about its Answer besides its name */
type AnswerDetails = {
  photo: Photo | null
  /** The English Wikipedia article's title, with underscores, or an empty string */
  article: string
  /** The scientific name, or an empty string for a clade without one */
  taxonName: string
  /** Wikidata's rank, such as `tribe`, or an empty string */
  rank: string
}

/**
 * A Wikimedia Commons file showing an Answer, or one of its members, by name,
 * when the Answer has no photo of its own
 */
export type Photo = { file: string; member: string | null }
