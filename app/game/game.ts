import { findClosestMiss } from '../puzzle/closeness.ts'
import type { Mode } from '../puzzle/mode.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { writeThumbnailUrl } from './commons.ts'
import {
  computeDepths,
  findCommonAncestor,
  indexNodesByOtt,
  isAncestor,
} from './tree.ts'
import type { GameTree } from './tree.ts'

export const createGame = (data: GameData): Game => {
  const { tree } = data
  const depths = computeDepths(tree)
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const schedule = resolveSchedule(data, nodesByOtt)
  const writeInSentence = createSentenceNamer(data)
  const examplesByOtt = new Map(data.examples)
  const singularNames = new Set(data.singularNames)

  /**
   * Places the Guesses that name a Clade in the pool, in order. It skips
   * repeats, Refused guesses, and anything after the Guess that solves the
   * Puzzle. When the last Guess is a Refused guess, the view reports how it
   * relates to the Answer
   */
  const viewPuzzle = (
    puzzle: PuzzleNumber,
    guessOtts: number[],
    mode: Mode,
  ): PuzzleView => {
    const answer = schedule[(puzzle - 1) % schedule.length]!
    /**
     * An example from each of the group's branches: its best-known member
     * unrelated to the Answer, which would give it away, and to the Guess,
     * which the player knows. Swapping keeps the count, so a missing example
     * never points to the Answer's branch
     */
    const listExamples = (group: number, guess: number): NameInSentence[] =>
      (examplesByOtt.get(tree.otts[group]!) ?? [])
        .map(branch =>
          branch
            .map(ott => nodesByOtt.get(ott)!)
            .find(example =>
              [answer.node, guess].every(
                node =>
                  !isAncestor(tree, depths, example, node) &&
                  !isAncestor(tree, depths, node, example),
              ),
            ),
        )
        .filter(example => example !== undefined)
        .map(example => writeInSentence(example, { withThe: true }))
    /**
     * A Refused guess, its Clue, and the group it rules out: one that shares
     * no more than a named group with the Answer can't hold it. A species
     * rules out too little to say
     */
    const describeRefusal = (node: number, guess: MissRecord): Refusal => {
      const clue = findClue({
        tree,
        guess,
        mode,
        writeInSentence,
        listExamples,
      })
      return {
        name: tree.names[node]!,
        clue,
        rulesOut:
          clue.kind !== `includes` &&
          clue.kind !== `one-of` &&
          !singularNames.has(tree.otts[node]!)
            ? writeInSentence(node)
            : null,
      }
    }
    const relate = (node: number): MissRecord => {
      const ancestor = findCommonAncestor(tree, depths, node, answer.node)
      return {
        node,
        ancestor,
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
    if (!hasMisses(placedMisses)) {
      return { ...view, status: `new`, misses: [] }
    }
    const lastNode = nodesByOtt.get(guessOtts.at(-1)!)
    const isLastRefused =
      lastNode !== undefined && !misses.some(({ node }) => node === lastNode)
    return {
      ...view,
      status: `playing`,
      misses: placedMisses,
      clue: findClue({
        tree,
        guess: findClosestMiss(misses),
        mode,
        writeInSentence,
        listExamples,
      }),
      refusal: isLastRefused
        ? describeRefusal(lastNode, relate(lastNode))
        : null,
    }
  }

  return { viewPuzzle, guessNames: listGuessNames(data) }
}

/**
 * How a Guess's Clade relates to the Answer. In every mode, the player learns
 * when the Answer includes it. Outside Hard mode, the player also learns when
 * the Answer is one of it, or else the narrowest named Clade holding both,
 * except the whole tree, which says nothing
 */
const findClue = ({
  tree,
  guess: { node, ancestor, isInsideAnswer },
  mode,
  writeInSentence,
  listExamples,
}: {
  tree: GameTree
  guess: MissRecord
  mode: Mode
  writeInSentence: (node: number) => NameInSentence
  listExamples: (group: number, guess: number) => NameInSentence[]
}): Clue => {
  if (isInsideAnswer) {
    return { kind: `includes`, clade: writeInSentence(node) }
  }
  if (mode === `hard`) {
    return { kind: `none` }
  }
  if (ancestor === node) {
    return { kind: `one-of`, clade: writeInSentence(node) }
  }
  let clade = ancestor
  while (!tree.otts[clade] && tree.parents[clade] !== -1) {
    clade = tree.parents[clade]!
  }
  return tree.otts[clade] && tree.parents[clade] !== -1
    ? {
        kind: `shared`,
        clade: writeInSentence(clade),
        examples: listExamples(clade, node),
      }
    : { kind: `none` }
}

/**
 * Writes a Clade's Display name as it reads in the middle of a sentence:
 * lowercased, unless it starts with a proper noun or is a scientific name. With
 * `withThe`, a species' singular name starts with "the"
 */
const createSentenceNamer = ({
  tree,
  capitalizedNames,
  scientificNames,
  singularNames,
  articles,
}: GameData): ((
  node: number,
  options?: { withThe?: boolean },
) => NameInSentence) => {
  const capitalized = new Set(capitalizedNames)
  const scientific = new Set(scientificNames)
  const singular = new Set(singularNames)
  const articlesByOtt = new Map(articles)
  return (node, { withThe = false } = {}) => {
    const ott = tree.otts[node]!
    const name = tree.names[node]!
    const isScientific = scientific.has(ott)
    const text =
      isScientific || capitalized.has(ott)
        ? name
        : `${name.charAt(0).toLowerCase()}${name.slice(1)}`
    return {
      text: withThe && singular.has(ott) ? `the ${text}` : text,
      isScientific,
      isCollective: !isScientific && COLLECTIVE_NAME.test(name),
      article: articlesByOtt.get(ott) ?? ``,
    }
  }
}

/** A Display name that names a group with a singular noun, such as "Beech family" */
const COLLECTIVE_NAME = / (?:family|subfamily|order|tribe)$/iu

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
  relate: (node: number) => MissRecord
  mode: Mode
}): { misses: MissRecord[]; isSolved: boolean } => {
  const misses: MissRecord[] = []
  let closestAge = Infinity
  for (const ott of new Set(guessOtts)) {
    const node = nodesByOtt.get(ott)
    if (node === answerNode) {
      return { misses, isSolved: true }
    }
    if (node === undefined) {
      continue
    }
    const miss = relate(node)
    // Every Miss inside the Answer shares the Answer's own age, so the
    // default mode counts each one, not only the first
    if (mode === `hard` || miss.isInsideAnswer || miss.splitAge < closestAge) {
      misses.push(miss)
      closestAge = Math.min(closestAge, miss.splitAge)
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

/** Sorts the names in place, alphabetically */
const sortByName = (names: GuessName[]): GuessName[] =>
  names.sort(([first], [second]) => first.localeCompare(second))

type ScheduledAnswer = { node: number; details: AnswerView }

/**
 * A Miss as the server places it: its node, and its common ancestor with the
 * Answer
 */
type MissRecord = { node: number; ancestor: number } & Relation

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
      /** How the closest Miss relates to the Answer */
      clue: Clue
      /** The last Guess, when it was a Refused guess */
      refusal: Refusal | null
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

/**
 * What the game says about the closest Miss or a Refused guess: the Answer
 * includes it, is one of it, or shares a named Clade with it
 */
export type Clue =
  | { kind: `includes`; clade: NameInSentence }
  | { kind: `one-of`; clade: NameInSentence }
  | {
      kind: `shared`
      clade: NameInSentence
      /** Members of the shared Clade that show its breadth */
      examples: NameInSentence[]
    }
  | { kind: `none` }

/** A Refused guess, and how it relates to the Answer */
export type Refusal = {
  name: string
  clue: Clue
  /** The group the Refused guess shows the Answer is outside, if it says */
  rulesOut: NameInSentence | null
}

/** A Clade's name as it reads in the middle of a sentence */
export type NameInSentence = {
  text: string
  isScientific: boolean
  /**
   * Whether it's a singular noun for the group, such as "beech family", which
   * reads as "in the beech family" where a plural reads as "owls"
   */
  isCollective: boolean
  /** The English Wikipedia article's title, or an empty string */
  article: string
}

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
  /**
   * The Clades whose English Display names keep their first capital in the
   * middle of a sentence, such as American crow
   */
  capitalizedNames: number[]
  /** The Clades whose Display names are scientific names */
  scientificNames: number[]
  /**
   * The Clades whose Display names are a species' singular English name, such
   * as Common raven, which a sentence gives an article
   */
  singularNames: number[]
  /** Each Clade's English Wikipedia article's title, for those with one */
  articles: [ott: number, article: string][]
  /**
   * Each named group's members that show its breadth: for each of its
   * branches, a few members, best known first
   */
  examples: [ott: number, branches: number[][]][]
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
