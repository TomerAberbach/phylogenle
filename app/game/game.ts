import { countRevealedFacts } from '../puzzle/answer-facts.ts'
import { findClosestMiss } from '../puzzle/closeness.ts'
import type { Mode } from '../puzzle/mode.ts'
import type { PuzzleNumber } from '../puzzle/puzzles.ts'
import { buildChronogram } from './chronogram.ts'
import type { Chronogram } from './chronogram.ts'
import { writeThumbnailUrl } from './commons.server.ts'
import {
  createIdeaLister,
  drawIdeas,
  IDEA_COUNT,
  MIN_BIGGER_IDEAS,
  MIN_MEMBER_IDEAS,
} from './guess-ideas.ts'
import {
  computeDepths,
  findCommonAncestor,
  indexNodesByOtt,
  ROOT,
} from './tree.ts'
import type { GameTree } from './tree.ts'

export const createGame = (data: GameData): Game => {
  const { tree } = data
  const depths = computeDepths(tree)
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const schedule = resolveSchedule(data, nodesByOtt)
  const species = new Set(data.species)
  const scientific = new Set(data.scientificNames)
  const articlesByOtt = new Map(data.articles)
  const explanationsByOtt = new Map(data.explanations)
  const writeInSentence = createSentenceNamer(data, { species, scientific })
  const fameRanks = new Map(
    data.fame.map((ott, rank) => [nodesByOtt.get(ott)!, rank]),
  )
  const listIdeas = createIdeaLister(tree, fameRanks)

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
      const clue = findClue(guess)
      if (clue.kind === `includes`) {
        // A Guess inside the Answer always counts
        throw new Error(
          `The Uncounted guess ${tree.names[guess.node]!} is inside the Answer`,
        )
      }
      return { name: writeInSentence(guess.node), ...clue }
    }
    /**
     * How a Guess's Clade relates to the Answer. In every mode, the player
     * learns when the Answer includes it. Outside Hard mode, the player also
     * learns when the Answer is one of it, or else the narrowest named Clade
     * holding both, except the whole tree, which says nothing, and the largest
     * named Clade holding the Guess that the Answer is outside
     */
    const findClue = (miss: MissRecord): Clue => {
      const { node, ancestor, isInsideAnswer } = miss
      if (isInsideAnswer) {
        return { kind: `includes`, clade: writeInSentence(node) }
      }
      if (mode === `hard`) {
        return { kind: `none`, rulesOut: null }
      }
      const group = findClueGroup(miss)
      if (group === node) {
        return { kind: `one-of`, clade: writeInSentence(node) }
      }
      const rulesOut = describeRuledOut(findRuledOut(node, ancestor))
      return group === null
        ? { kind: `none`, rulesOut }
        : { kind: `shared`, clade: writeInSentence(group), rulesOut }
    }
    /**
     * The group a Clue about a Miss outside the Answer names, which holds the
     * Answer: the Miss's own Clade when it holds the Answer, or else the
     * narrowest named Clade holding both. Null when only the whole tree does
     */
    const findClueGroup = ({ node, ancestor }: MissRecord): number | null =>
      ancestor === node ? node : findNamedGroup(ancestor)
    /**
     * The largest named Clade that holds the Guess and splits from the Answer
     * at `split`, all of which the Answer is outside. Stops below the first
     * Clade the taxonomy puts the Answer in, since the tree may have its members
     * wrong. Null when none is left
     */
    const findRuledOut = (node: number, split: number): number | null => {
      let largest: number | null = null
      for (let clade = node; clade !== split; clade = tree.parents[clade]!) {
        const ott = tree.otts[clade]!
        if (answer.disputedGroups.has(ott)) {
          break
        }
        if (ott) {
          largest = clade
        }
      }
      return largest
    }
    /**
     * Guess ideas, which depend on the Answer only through what the Clues said,
     * so they may include it. Null in Hard mode, and with too few left, since
     * the last would be the Answer
     */
    const findGuessIdeas = (
      closest: MissRecord,
      misses: MissRecord[],
    ): GuessIdeas | null => {
      if (mode === `hard`) {
        return null
      }
      const from = closest.isInsideAnswer ? `bigger` : `members`
      const nodes =
        from === `bigger`
          ? listBiggerGroups(misses)
          : listMemberIdeas(closest, misses)
      const minimum = from === `bigger` ? MIN_BIGGER_IDEAS : MIN_MEMBER_IDEAS
      return nodes.length < minimum
        ? null
        : {
            from,
            clades: nodes.map(node => ({
              ott: tree.otts[node]!,
              name: tree.names[node]!,
              isScientific: scientific.has(tree.otts[node]!),
              shortText:
                explanationsByOtt.get(tree.otts[node]!)?.shortText ?? ``,
            })),
          }
    }
    /**
     * Ideas from the group the closest Miss's Clue names, or from the whole
     * tree when it names none, outside every Clade a Clue has ruled out
     */
    const listMemberIdeas = (
      closest: MissRecord,
      misses: MissRecord[],
    ): number[] => {
      const group = findClueGroup(closest)
      const shortlist = listIdeas({
        group: group ?? ROOT,
        ruledOut: new Set(
          misses
            .filter(({ isInsideAnswer }) => !isInsideAnswer)
            .map(({ node, ancestor }) => findRuledOut(node, ancestor))
            .filter(clade => clade !== null),
        ),
        guessed: new Set(misses.map(({ node }) => node)),
      })
      return drawIdeas({
        shortlist,
        otts: tree.otts,
        guessOtts: misses.map(({ node }) => tree.otts[node]!),
      })
    }
    /**
     * The best-known groups holding every Guess the Answer includes and none
     * of the others, from the smallest
     */
    const listBiggerGroups = (misses: MissRecord[]): number[] => {
      const inside = misses.filter(({ isInsideAnswer }) => isInsideAnswer)
      // Going up, the first Clade to hold another Guess is its common ancestor
      // with the Answer
      const otherHolders = new Set(
        misses
          .filter(({ isInsideAnswer }) => !isInsideAnswer)
          .map(({ ancestor }) => ancestor),
      )
      const groups: number[] = []
      let clade = inside
        .map(({ node }) => node)
        .reduce((first, second) =>
          findCommonAncestor(tree, depths, first, second),
        )
      for (
        ;
        clade !== ROOT && !otherHolders.has(clade);
        clade = tree.parents[clade]!
      ) {
        if (tree.otts[clade] && misses.every(({ node }) => node !== clade)) {
          groups.push(clade)
        }
      }
      const best = new Set(
        groups
          .toSorted(
            (first, second) => fameRanks.get(first)! - fameRanks.get(second)!,
          )
          .slice(0, IDEA_COUNT),
      )
      return groups.filter(clade => best.has(clade))
    }
    /** The ruled-out Clade's name, or null for a species, which says little */
    const describeRuledOut = (clade: number | null): NameInSentence | null =>
      clade === null || species.has(tree.otts[clade]!)
        ? null
        : writeInSentence(clade)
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
      ({ node, ancestor, splitAge, isInsideAnswer, counts }): PlacedMiss => ({
        ott: tree.otts[node]!,
        name: tree.names[node]!,
        splitAge,
        isInsideAnswer,
        holdsAnswer: mode !== `hard` && ancestor === node,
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
    const countedMisses = misses.filter(({ counts }) => counts)
    const closest = findClosestMiss(countedMisses)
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
          : answer.facts.slice(0, countRevealedFacts(countedMisses.length)),
    }
  }

  /**
   * The narrowest named Clade at or above a node, except the whole tree, or
   * null when there's none
   */
  const findNamedGroup = (node: number): number | null => {
    let clade = node
    while (!tree.otts[clade] && clade !== ROOT) {
      clade = tree.parents[clade]!
    }
    return tree.otts[clade] && clade !== ROOT ? clade : null
  }

  /**
   * A Clade's Explanation, or null for an OTT outside the Guess pool. It takes
   * no Puzzle, so it can't depend on an Answer
   */
  const explain = (ott: number): ExplanationView | null => {
    if (!nodesByOtt.has(ott)) {
      return null
    }
    const { sentence = ``, photos = [] } = explanationsByOtt.get(ott) ?? {}
    return {
      sentence,
      article: articlesByOtt.get(ott) ?? ``,
      photos: photos.map(photo => ({
        file: photo.file,
        thumbnailUrl: writeThumbnailUrl(photo.file),
        name: tree.names[nodesByOtt.get(photo.ott)!]!,
        isScientific: scientific.has(photo.ott),
      })),
    }
  }

  return {
    viewPuzzle,
    explain,
    guessNames: listGuessNames(data),
    shortTexts: data.explanations.map(([ott, { shortText }]) => [
      ott,
      shortText,
    ]),
  }
}

/**
 * Writes a Clade's Display name as it reads in the middle of a sentence:
 * lowercased, unless it starts with a proper noun or is a scientific name
 */
const createSentenceNamer = (
  {
    tree,
    capitalizedNames,
    collectiveNames,
    singularNames,
    massNames,
    members,
  }: GameData,
  {
    species,
    scientific,
  }: { species: ReadonlySet<number>; scientific: ReadonlySet<number> },
): ((node: number) => NameInSentence) => {
  const capitalized = new Set(capitalizedNames)
  const membersByOtt = new Map(members)
  const forms = new Map<number, NameForm>([
    ...collectiveNames.map(ott => [ott, `collective`] as const),
    ...singularNames.map(ott => [ott, `singular`] as const),
    ...massNames.map(ott => [ott, `mass`] as const),
    ...Array.from(scientific, ott => [ott, `scientific`] as const),
  ])
  return node => {
    const ott = tree.otts[node]!
    const name = tree.names[node]!
    const form = forms.get(ott) ?? `plural`
    const text =
      form === `scientific` || capitalized.has(ott)
        ? name
        : `${name.charAt(0).toLowerCase()}${name.slice(1)}`
    return {
      ott,
      title: name,
      text,
      form,
      isSpecies: species.has(ott),
      member: membersByOtt.get(ott) ?? null,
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
    answers.map(
      ({
        ott,
        photo,
        facts,
        disputedGroups,
        ...details
      }): [number, ScheduledAnswer] => {
        const node = nodesByOtt.get(ott)
        if (node === undefined) {
          throw new Error(`The Game tree lacks the Answer with OTT ${ott}`)
        }
        return [
          ott,
          {
            node,
            facts,
            disputedGroups: new Set(disputedGroups),
            details: {
              ...details,
              photo: photo && {
                ...photo,
                thumbnailUrl: writeThumbnailUrl(photo.file),
              },
            },
          },
        ]
      },
    ),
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
 * Each named Clade's Display name, then every Alias, best-known Clades first
 */
const listGuessNames = ({
  tree,
  aliases,
  bestKnown,
}: GameData): GuessName[] => {
  const ranks = new Map(bestKnown.map((ott, rank) => [ott, rank]))
  const rankOf = (ott: number) => ranks.get(ott) ?? bestKnown.length
  // Stable, so a Clade's aliases keep their order
  const sortByKnownness = (names: GuessName[]): GuessName[] =>
    names.sort(([, first], [, second]) => rankOf(first) - rankOf(second))
  const displayNames: GuessName[] = []
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      displayNames.push([tree.names[node]!, ott])
    }
  }
  const aliasNames = aliases.flatMap(([ott, cladeAliases]) =>
    cladeAliases.map((alias): GuessName => [alias, ott]),
  )
  return [...sortByKnownness(displayNames), ...sortByKnownness(aliasNames)]
}

type ScheduledAnswer = {
  node: number
  facts: string[]
  /** The OTTs of the groups the taxonomy puts it in but the tree doesn't */
  disputedGroups: ReadonlySet<number>
  details: AnswerView
}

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
   * group with the best-known Clades first
   */
  guessNames: GuessName[]
  /** A Clade's Explanation, or null for an OTT outside the Guess pool */
  explain: (ott: number) => ExplanationView | null
  /** Each Clade's short text, for those with an Explanation */
  shortTexts: [ott: number, shortText: string][]
}

/** A Clade's Explanation as players see it */
export type ExplanationView = {
  /** One plain sentence about the Clade, or an empty string */
  sentence: string
  /** The English Wikipedia article's title, or an empty string */
  article: string
  /** Its Photos, each named for the Clade it shows */
  photos: {
    file: string
    thumbnailUrl: string
    name: string
    isScientific: boolean
  }[]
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
       * Outside Hard mode, the Answer facts the counted Misses have revealed,
       * from vague to telling
       */
      answerFacts: string[]
      /** Null in Hard mode or with too few left */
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
  /** Whether the Answer is one of it. Always false in Hard mode, which hides it */
  holdsAnswer: boolean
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
  | {
      kind: `shared`
      clade: NameInSentence
      /**
       * The largest named Clade holding the Guess that the Answer is outside,
       * below any the taxonomy puts the Answer in
       */
      rulesOut: NameInSentence | null
    }
  | { kind: `none`; rulesOut: NameInSentence | null }

/**
 * An Uncounted guess, and how it relates to the Answer: the Answer is one of it,
 * the two share a named group, or nothing names what they share. Unless the
 * guess holds the Answer, `rulesOut` is the largest named Clade holding the
 * guess that the Answer is outside, as on a Clue
 */
export type UncountedGuess = { name: NameInSentence } & Exclude<
  Clue,
  { kind: `includes` }
>

/** Well-known Clades for the player to guess */
export type GuessIdeas = {
  /**
   * Where they're from: the members of the group the Clue names, or of the
   * whole tree, or the groups bigger than a Guess the Answer includes
   */
  from: `members` | `bigger`
  clades: {
    ott: number
    name: string
    /** Whether the Display name is a scientific name */
    isScientific: boolean
    /** Its Explanation's short text, or an empty string */
    shortText: string
  }[]
}

/** A Clade's name as it reads in the middle of a sentence */
export type NameInSentence = {
  ott: number
  /** The Display name, as it reads on its own */
  title: string
  text: string
  form: NameForm
  /** Whether it's one species, whatever its form */
  isSpecies: boolean
  /** What one member is, such as "an owl", or null without a natural phrase */
  member: string | null
}

/**
 * How a name reads as a noun: a plural, such as "owls", a singular noun for a
 * group as a whole, such as "beech family", a singular noun for one organism,
 * such as "lion", a mass noun, such as "cotton", or a scientific name
 */
export type NameForm =
  `plural` | `collective` | `singular` | `mass` | `scientific`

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
  /** The Clades whose English Display names are singular, such as Lion */
  singularNames: number[]
  /** The Clades whose English Display names are mass nouns, such as Cotton */
  massNames: number[]
  /** What one member of each plural or mass name is, such as "an owl" */
  members: [ott: number, member: string][]
  /** The Clades that are species, which a Clue never rules out */
  species: number[]
  /** Each Clade's English Wikipedia article's title, for those with one */
  articles: [ott: number, article: string][]
  /** Each Clade's Explanation, for those with one */
  explanations: [
    ott: number,
    explanation: {
      sentence: string
      /** The few words under its name on a chip */
      shortText: string
      /** Commons files, each with the OTT of the Clade it shows */
      photos: { ott: number; file: string }[]
    },
  ][]
  /** Every named Clade's OTT, in the order to suggest them as Guess ideas */
  fame: number[]
  /** Every named Clade's OTT, by how well known it is alone, best first */
  bestKnown: number[]
  /** Each Answer in the schedule, sorted by OTT */
  answers: ({
    ott: number
    /** Its Answer facts, from vague to telling */
    facts: string[]
    /** The Guess pool's groups the taxonomy puts it in but the tree doesn't */
    disputedGroups: number[]
  } & AnswerDetails)[]
  /**
   * Each Puzzle's Answer by OTT: Puzzle n's is entry n - 1.
   * The pipeline writes years of Puzzles ahead, in a random order, and keeps
   * the Answers of Puzzles that may have been played
   */
  schedule: number[]
  /**
   * The Puzzle to deploy before, since the data replaces its Answer and players
   * may otherwise play the old one, or null
   */
  deployBefore: number | null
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
