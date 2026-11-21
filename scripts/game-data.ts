import type { AnswerDetails, GameData, Photo } from '../app/game.ts'
import { computeDepths, indexNodesByOtt, isAncestor } from '../app/tree.ts'
import type { GameTree } from '../app/tree.ts'
import type { Candidate } from './candidates.ts'
import { induceSubtree } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'
import { MADE_UP_NAME_PREFIX } from './gaps.ts'
import type { AcceptedVerdict, Verdict } from './verdicts.ts'

/**
 * Builds the game's data from the accepted Verdicts: the Dated tree pruned to
 * the Guess pool and the splits between its Clades, every name players may
 * type, and the Answer schedule
 */
export const buildGameData = ({
  tree,
  candidates,
  verdicts,
  articles = new Map(),
  previous,
  keepThrough,
  randomInt,
}: {
  tree: DatedTree
  candidates: Candidate[]
  verdicts: Verdict[]
  /**
   * The English Wikipedia article each Candidate without one leads to by
   * name, by OTT
   */
  articles?: ReadonlyMap<number, string>
  previous?: Pick<GameData, `schedule`>
  /** The last Puzzle whose Answer the previous schedule keeps */
  keepThrough: number
  /**
   * Cryptographically random, so no one can work out the schedule from the
   * pool
   */
  randomInt: (max: number) => number
}): GameData => {
  const accepted = dropNestedNamesakes(
    tree,
    verdicts.filter((verdict): verdict is AcceptedVerdict => verdict.accept),
    new Map(candidates.map(({ ott, sitelinks }) => [ott, sitelinks])),
  )
  const subtree = induceSubtree(tree, node => accepted.has(tree.otts[node]!))
  const displayNames = disambiguate(
    [...subtree.otts].filter(ott => accepted.has(ott)),
    accepted,
  )
  const gameTree = toGameTree(subtree, displayNames)
  const schedule = scheduleAnswers({
    pool: gameTree.otts.filter(ott => ott && accepted.get(ott)!.answer),
    kept: keepPlayedAnswers(previous?.schedule ?? [], keepThrough),
    isGuessable: ott => displayNames.has(ott),
    randomInt,
  })
  return {
    tree: gameTree,
    aliases: listUniqueAliases(gameTree.otts.filter(Boolean), accepted),
    answers: describeAnswers(
      tree,
      [...new Set(schedule)].toSorted((first, second) => first - second),
      displayNames,
      candidates,
      accepted,
      articles,
    ),
    schedule,
  }
}

/** Keeps only the Clades of the Guess pool, with ages rounded to 0.01 Mya */
const toGameTree = (
  subtree: DatedTree,
  displayNames: ReadonlyMap<number, string>,
): GameTree => {
  const otts = [...subtree.otts].map(ott => (displayNames.has(ott) ? ott : 0))
  return {
    parents: [...subtree.parents],
    ages: [...subtree.ages].map(age => Math.round(age * 100) / 100),
    otts,
    names: otts.map(ott => (ott ? displayNames.get(ott)! : ``)),
  }
}

/**
 * The Answers of Puzzles 1 to `keepThrough`, wrapping around the previous
 * schedule as the game does
 */
const keepPlayedAnswers = (previous: number[], keepThrough: number) =>
  previous.length === 0
    ? []
    : Array.from(
        { length: keepThrough },
        (_, index) => previous[index % previous.length]!,
      )

/** Puzzles to schedule after the kept ones, about ten years */
const PUZZLES_AHEAD = 3650

/**
 * Keeps the Answers of Puzzles that may have been played, then schedules the
 * pool for years ahead. The first pass puts Answers never scheduled first,
 * then those scheduled longest ago. Each later pass is in its own random order
 */
const scheduleAnswers = ({
  pool,
  kept,
  isGuessable,
  randomInt,
}: {
  pool: number[]
  kept: number[]
  isGuessable: (ott: number) => boolean
  randomInt: (max: number) => number
}): number[] => {
  const lost = new Set(kept.filter(ott => !isGuessable(ott)))
  if (lost.size > 0) {
    throw new Error(
      `Puzzles that may have been played have Answers that left the Guess pool, with OTTs ${[...lost].join(`, `)}. Accept them again`,
    )
  }
  const sorted = pool.toSorted((first, second) => first - second)
  const lastScheduled = new Map(kept.map((ott, index) => [ott, index]))
  const schedule = [
    ...kept,
    ...shuffle(sorted, randomInt).toSorted(
      (first, second) =>
        (lastScheduled.get(first) ?? -1) - (lastScheduled.get(second) ?? -1),
    ),
  ]
  while (pool.length > 0 && schedule.length < kept.length + PUZZLES_AHEAD) {
    schedule.push(...shuffle(sorted, randomInt))
  }
  return schedule
}

/** A Fisher–Yates shuffle */
const shuffle = <T>(
  values: readonly T[],
  randomInt: (max: number) => number,
): T[] => {
  const shuffled = [...values]
  for (let index = shuffled.length - 1; index > 0; index--) {
    const other = randomInt(index + 1)
    const value = shuffled[index]!
    shuffled[index] = shuffled[other]!
    shuffled[other] = value
  }
  return shuffled
}

/**
 * Keeps one of each set of Clades that share a Display name where one contains
 * another, such as Celery for both the species and its genus: the best known.
 * Namesakes apart in the tree, such as two unrelated robins, stay
 */
const dropNestedNamesakes = (
  tree: DatedTree,
  verdicts: AcceptedVerdict[],
  sitelinks: ReadonlyMap<number, number>,
): Map<number, AcceptedVerdict> => {
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const depths = computeDepths(tree)
  const contains = (ancestorOtt: number, ott: number): boolean => {
    const ancestor = nodesByOtt.get(ancestorOtt)
    const node = nodesByOtt.get(ott)
    return (
      ancestor !== undefined &&
      node !== undefined &&
      isAncestor(tree, depths, ancestor, node)
    )
  }
  const dropped = new Set<number>()
  for (const namesakes of Map.groupBy(verdicts, ({ displayName }) =>
    displayName.toLowerCase(),
  ).values()) {
    const ranked = namesakes.toSorted(
      (first, second) =>
        (sitelinks.get(second.ott) ?? 0) - (sitelinks.get(first.ott) ?? 0),
    )
    for (const [index, verdict] of ranked.entries()) {
      const isNestedInKept = ranked
        .slice(0, index)
        .some(
          kept =>
            !dropped.has(kept.ott) &&
            (contains(kept.ott, verdict.ott) ||
              contains(verdict.ott, kept.ott)),
        )
      if (isNestedInKept) {
        dropped.add(verdict.ott)
      }
    }
  }
  return new Map(
    verdicts
      .filter(({ ott }) => !dropped.has(ott))
      .map(verdict => [verdict.ott, verdict]),
  )
}

/**
 * Gives each Answer its photo, its Wikipedia article, and its scientific name
 * and rank, from its Candidate. An Answer whose Candidate lacks an article
 * gets the one its names lead to
 */
const describeAnswers = (
  tree: DatedTree,
  answerOtts: number[],
  displayNames: ReadonlyMap<number, string>,
  candidates: Candidate[],
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
  articles: ReadonlyMap<number, string>,
): GameData[`answers`] => {
  const photos = choosePhotos(tree, answerOtts, displayNames, candidates)
  const candidatesByOtt = new Map(
    candidates.map(candidate => [candidate.ott, candidate]),
  )
  return answerOtts.map((ott): GameData[`answers`][number] => {
    const candidate = candidatesByOtt.get(ott)
    const details: AnswerDetails = {
      photo: photos.get(ott) ?? null,
      article: [candidate?.article, articles.get(ott)].find(Boolean) ?? ``,
      taxonName: writeRealTaxonName(
        candidate?.taxonName ?? verdicts.get(ott)!.taxonName,
      ),
      rank: candidate?.rank ?? ``,
    }
    return { ott, ...details }
  })
}

/** The scientific name, or an empty string for one the pipeline made up */
const writeRealTaxonName = (taxonName: string): string =>
  taxonName.startsWith(MADE_UP_NAME_PREFIX) ? `` : taxonName

/**
 * Gives each Answer its own photo, or else the photo of its best-known member
 * by sitelinks, from the Guess pool when one there has a photo
 */
const choosePhotos = (
  tree: DatedTree,
  answerOtts: number[],
  displayNames: ReadonlyMap<number, string>,
  candidates: Candidate[],
): Map<number, Photo> => {
  const photoFilesByOtt = new Map(
    candidates
      .filter(({ photo }) => photo)
      .map(({ ott, photo }) => [ott, photo]),
  )
  const photos = new Map<number, Photo>()
  for (const ott of answerOtts) {
    const file = photoFilesByOtt.get(ott)
    if (file) {
      photos.set(ott, { file, member: null })
    }
  }
  const lacking = new Set(answerOtts.filter(ott => !photos.has(ott)))
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const members = candidates
    .filter(({ photo }) => photo)
    .toSorted(
      (first, second) =>
        Number(displayNames.has(second.ott)) -
          Number(displayNames.has(first.ott)) ||
        second.sitelinks - first.sitelinks,
    )
  for (const { ott, photo, names, taxonName } of members) {
    const memberNode = nodesByOtt.get(ott)
    if (memberNode === undefined) {
      continue
    }
    for (
      let node = tree.parents[memberNode]!;
      node !== -1 && lacking.size > 0;
      node = tree.parents[node]!
    ) {
      const ancestor = tree.otts[node]!
      if (lacking.has(ancestor)) {
        lacking.delete(ancestor)
        photos.set(ancestor, {
          file: photo,
          member: displayNames.get(ott) ?? names[0] ?? taxonName,
        })
      }
    }
  }
  return photos
}

/**
 * Gives each Clade its Display name, adding the scientific name to names that
 * more than one Clade has, such as `Robin (Erithacus rubecula)`
 */
const disambiguate = (
  otts: number[],
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
): Map<number, string> => {
  const counts = new Map<string, number>()
  for (const ott of otts) {
    const key = verdicts.get(ott)!.displayName.toLowerCase()
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return new Map(
    otts.map(ott => {
      const { displayName, taxonName } = verdicts.get(ott)!
      return [
        ott,
        counts.get(displayName.toLowerCase())! > 1
          ? `${displayName} (${taxonName})`
          : displayName,
      ]
    }),
  )
}

/**
 * Starts the name with a capital letter, as Display names do, so the names
 * players see are capitalized alike
 */
const capitalize = (name: string): string =>
  name.charAt(0).toLocaleUpperCase(`en`) + name.slice(1)

/**
 * Keeps the aliases that mean one Clade, and drops any that repeats a display
 * name before disambiguation, so typing a name never means two things
 */
const listUniqueAliases = (
  otts: number[],
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
): [number, string[]][] => {
  const taken = new Set(
    otts.map(ott => verdicts.get(ott)!.displayName.toLowerCase()),
  )
  const owners = new Map<string, Set<number>>()
  for (const ott of otts) {
    for (const alias of verdicts.get(ott)!.aliases) {
      const key = alias.trim().toLowerCase()
      owners.set(key, (owners.get(key) ?? new Set()).add(ott))
    }
  }
  return otts
    .map((ott): [number, string[]] => {
      const seen = new Set<string>()
      const aliases = verdicts.get(ott)!.aliases.filter(alias => {
        const key = alias.trim().toLowerCase()
        const isUnique =
          key !== `` &&
          !taken.has(key) &&
          owners.get(key)!.size === 1 &&
          !seen.has(key)
        seen.add(key)
        return isUnique
      })
      return [ott, aliases.map(alias => capitalize(alias.trim()))]
    })
    .filter(([, aliases]) => aliases.length > 0)
}
