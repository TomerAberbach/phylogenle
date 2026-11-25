import { findClosestMiss } from '../puzzle/closeness.ts'
import type { Mode } from '../puzzle/mode.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { writeThumbnailUrl } from './commons.server.ts'
import { createIdeaLister } from './guess-ideas.ts'
import { computeDepths, findCommonAncestor, indexNodesByOtt } from './tree.ts'
import type { GameTree } from './tree.ts'

export const createGame = (data: GameData): Game => {
  const { tree } = data
  const depths = computeDepths(tree)
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const schedule = resolveSchedule(data, nodesByOtt)
  const species = new Set(data.species)
  const writeInSentence = createSentenceNamer(data, species)
  const articlesByOtt = new Map(data.articles)
  const factsByOtt = new Map(data.answerFacts)
  const scientific = new Set(data.scientificNames)
  const listIdeas = createIdeaLister(
    tree,
    new Map(data.fame.map((ott, rank) => [nodesByOtt.get(ott)!, rank])),
  )

  /**
   * Places the Guesses that name a Clade in the pool, in order. It skips
   * repeats and anything after the Guess that solves the Puzzle. When the
   * last Guess is an Uncounted guess, the view reports how it relates to the
   * Answer
   */
  const viewPuzzle = (
    puzzle: PuzzleNumber,
    guessOtts: number[],
    mode: Mode,
  ): PuzzleView => {
    const answer = schedule[puzzle - 1]
    if (!answer) {
      // The pipeline schedules ten years ahead, so the data is stale
      throw new Error(
        `The game's data schedules no Answer for Puzzle ${puzzle}. Build it again`,
      )
    }
    /** An Uncounted guess and its Clue */
    const describeUncountedGuess = (guess: MissRecord): UncountedGuess => {
      const name = tree.names[guess.node]!
      const clue = findClue(guess)
      switch (clue.kind) {
        case `one-of`:
          return { kind: `one-of`, name, clade: clue.clade }
        case `shared`:
          return {
            kind: `shared`,
            name,
            clade: clue.clade,
            rulesOut: clue.rulesOut,
          }
        case `none`:
          return { kind: `none`, name, rulesOut: clue.rulesOut }
        case `includes`:
          // A Guess inside the Answer always counts
          throw new Error(`The Uncounted guess ${name} is inside the Answer`)
      }
    }
    /**
     * How a Guess's Clade relates to the Answer. In every mode, the player
     * learns when the Answer includes it. Outside Hard mode, the player also
     * learns when the Answer is one of it, or else the narrowest named Clade holding both, except the whole tree,
     * which says nothing, and the largest named Clade holding the Guess that
     * the Answer is outside
     */
    const findClue = ({ node, ancestor, isInsideAnswer }: MissRecord): Clue => {
      if (isInsideAnswer) {
        return { kind: `includes`, clade: writeInSentence(node) }
      }
      if (mode === `hard`) {
        return { kind: `none`, rulesOut: null }
      }
      if (ancestor === node) {
        return { kind: `one-of`, clade: writeInSentence(node) }
      }
      const ruledOut = findRuledOut(node, ancestor)
      const clade = findNamedGroup(ancestor)
      return clade === null
        ? { kind: `none`, rulesOut: describeRuledOut(ruledOut, node) }
        : {
            kind: `shared`,
            clade: writeInSentence(clade),
            rulesOut: describeRuledOut(ruledOut, node),
          }
    }
    /**
     * The group a Clue about a Miss names, which holds the Answer: the Miss's
     * own Clade when it holds the Answer, or else the narrowest named Clade
     * holding both. Null in Hard mode, when the Answer holds the Miss, and
     * when only the whole tree holds both
     */
    const findClueGroup = ({
      node,
      ancestor,
      isInsideAnswer,
    }: MissRecord): number | null => {
      if (isInsideAnswer || mode === `hard`) {
        return null
      }
      return ancestor === node ? node : findNamedGroup(ancestor)
    }
    /**
     * The largest named Clade that holds the Guess and splits from the Answer
     * at `split`, all of which the Answer is outside
     */
    const findRuledOut = (node: number, split: number): number => {
      let largest = node
      for (
        let clade = tree.parents[node]!;
        clade !== split;
        clade = tree.parents[clade]!
      ) {
        if (tree.otts[clade]) {
          largest = clade
        }
      }
      return largest
    }
    /**
     * Guess ideas from the group the closest Miss's Clue names, outside every
     * Clade a Clue has ruled out. They depend on the Answer only through what
     * the Clues said, so they may include it
     */
    const findGuessIdeas = (
      closest: MissRecord,
      misses: MissRecord[],
    ): GuessIdeas | null => {
      const group = findClueGroup(closest)
      if (group === null) {
        return null
      }
      const ideas = listIdeas({
        group,
        ruledOut: new Set(
          misses
            .filter(
              ({ node, ancestor, isInsideAnswer }) =>
                !isInsideAnswer && ancestor !== node,
            )
            .map(({ node, ancestor }) => findRuledOut(node, ancestor)),
        ),
        guessed: new Set(misses.map(({ node }) => node)),
      })
      return ideas.length === 0
        ? null
        : {
            group: writeInSentence(group),
            clades: ideas.map(node => ({
              ott: tree.otts[node]!,
              name: tree.names[node]!,
              isScientific: scientific.has(tree.otts[node]!),
            })),
          }
    }
    /**
     * The ruled-out Clade's name, with the Guess it holds when it's larger, or
     * null for a species, which says little
     */
    const describeRuledOut = (clade: number, guess: number): RuledOut | null =>
      species.has(tree.otts[clade]!)
        ? null
        : {
            clade: writeInSentence(clade),
            guess:
              clade === guess
                ? null
                : writeInSentence(guess, { withThe: true }),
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
      ({ node, splitAge, isInsideAnswer, counts }): PlacedMiss => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        article: articlesByOtt.get(tree.otts[node]!) ?? ``,
        splitAge,
        isInsideAnswer,
        counts,
      }),
    )
    const view = {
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
    const last = misses.find(({ node }) => node === lastNode)
    const closest = findClosestMiss(misses.filter(({ counts }) => counts))
    return {
      ...view,
      status: `playing`,
      misses: placedMisses,
      clue: findClue(closest),
      guessIdeas: findGuessIdeas(closest, misses),
      uncountedGuess:
        last && !last.counts ? describeUncountedGuess(last) : null,
      answerFacts:
        mode === `hard`
          ? []
          : (factsByOtt.get(tree.otts[answer.node]!) ?? []).slice(
              0,
              placedMisses.filter(({ counts }) => counts).length,
            ),
    }
  }

  /**
   * The narrowest named Clade at or above a node, except the whole tree, or
   * null when there's none
   */
  const findNamedGroup = (node: number): number | null => {
    let clade = node
    while (!tree.otts[clade] && tree.parents[clade] !== -1) {
      clade = tree.parents[clade]!
    }
    return tree.otts[clade] && tree.parents[clade] !== -1 ? clade : null
  }

  return { viewPuzzle, guessNames: listGuessNames(data) }
}

/**
 * Writes a Clade's Display name as it reads in the middle of a sentence:
 * lowercased, unless it starts with a proper noun or is a scientific name. With
 * `withThe`, a species' singular name starts with "the"
 */
const createSentenceNamer = (
  {
    tree,
    capitalizedNames,
    scientificNames,
    collectiveNames,
    articles,
  }: GameData,
  species: ReadonlySet<number>,
): ((node: number, options?: { withThe?: boolean }) => NameInSentence) => {
  const capitalized = new Set(capitalizedNames)
  const collective = new Set(collectiveNames)
  const scientific = new Set(scientificNames)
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
      text: withThe && !isScientific && species.has(ott) ? `the ${text}` : text,
      isScientific,
      isCollective: collective.has(ott),
      article: articlesByOtt.get(ott) ?? ``,
    }
  }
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

/**
 * Places the Guesses that name a Clade in the pool, in order, until one
 * solves the Puzzle, skipping repeats. Outside Hard mode, a Miss counts only
 * when it's closer than every earlier counted Miss or inside the Answer
 */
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
}): { misses: (MissRecord & { counts: boolean })[]; isSolved: boolean } => {
  const misses: (MissRecord & { counts: boolean })[] = []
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
    const counts =
      mode === `hard` || miss.isInsideAnswer || miss.splitAge < closestAge
    misses.push({ ...miss, counts })
    if (counts) {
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
      /** The last Guess, when it was an Uncounted guess */
      uncountedGuess: UncountedGuess | null
      /**
       * Outside Hard mode, one Answer fact for each counted Miss, from vague
       * to telling
       */
      answerFacts: string[]
      /** Guess ideas from the group the Clue names, if it names one */
      guessIdeas: GuessIdeas | null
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

type PlacedMiss = {
  ott: number
  name: string
  /** The English Wikipedia article's title, or an empty string */
  article: string
  /** Whether it counts, or is an Uncounted guess */
  counts: boolean
} & Relation

/**
 * What the game says about the closest Miss or an Uncounted guess: the Answer
 * includes it, is one of it, or shares a named Clade with it
 */
type Clue =
  | { kind: `includes`; clade: NameInSentence }
  | { kind: `one-of`; clade: NameInSentence }
  | { kind: `shared`; clade: NameInSentence; rulesOut: RuledOut | null }
  | { kind: `none`; rulesOut: RuledOut | null }

/**
 * The largest named Clade holding a Guess that the Answer is outside, and the
 * Guess, unless it's the Clade itself
 */
export type RuledOut = { clade: NameInSentence; guess: NameInSentence | null }

/**
 * An Uncounted guess, and how it relates to the Answer: the Answer is one of it,
 * the two share a named group, or nothing names what they share. Unless the
 * guess holds the Answer, `rulesOut` is the largest named Clade holding the
 * guess that the Answer is outside, as on a Clue
 */
export type UncountedGuess = { name: string } & (
  | { kind: `one-of`; clade: NameInSentence }
  | { kind: `shared`; clade: NameInSentence; rulesOut: RuledOut | null }
  | { kind: `none`; rulesOut: RuledOut | null }
)

/** Well-known Clades of the group a Clue names, which the player can guess */
export type GuessIdeas = {
  group: NameInSentence
  clades: {
    ott: number
    name: string
    /** Whether the Display name is a scientific name */
    isScientific: boolean
  }[]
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
   * The Clades whose English Display names are singular nouns for the group,
   * such as Beech family, which a sentence puts after "in the"
   */
  collectiveNames: number[]
  /**
   * The Clades that are species, whose English Display names are singular,
   * such as Common raven, so a sentence gives them an article
   */
  species: number[]
  /** Each Clade's English Wikipedia article's title, for those with one */
  articles: [ott: number, article: string][]
  /** Every named Clade's OTT, in the order to suggest them as Guess ideas */
  fame: number[]
  /** Each Answer in the schedule, sorted by OTT */
  answers: ({ ott: number } & AnswerDetails)[]
  /** Each scheduled Answer's Answer facts, from vague to telling, by OTT */
  answerFacts: [ott: number, facts: string[]][]
  /**
   * Each Puzzle's Answer by OTT: Puzzle n's is entry n - 1.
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
export type Photo = {
  file: string
  member: { name: string; isScientific: boolean } | null
}
