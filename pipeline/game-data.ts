import type { GameData, Photo } from '../app/game/game.ts'
import { computeDepths, indexNodesByOtt, isAncestor } from '../app/game/tree.ts'
import type { GameTree } from '../app/game/tree.ts'
import { scheduleAnswers } from './answer-schedule.ts'
import { listGroupExamples } from './group-examples.ts'
import { isSpecies } from './names/candidates.ts'
import type { Candidate } from './names/candidates.ts'
import { isMadeUpName, spellings } from './names/gaps.ts'
import type { NameForm } from './names/name-forms.ts'
import { isScientificDisplayName } from './names/verdicts.ts'
import type { AcceptedVerdict, Verdict } from './names/verdicts.ts'
import { induceSubtree } from './tree/dated-tree.ts'
import type { DatedTree } from './tree/dated-tree.ts'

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
  casing = new Map(),
  nameForms = new Map(),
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
  /**
   * Whether each English Display name keeps its first capital in the middle of
   * a sentence, by name
   */
  casing?: ReadonlyMap<string, boolean>
  /** How each English Display name reads as a noun, by name */
  nameForms?: ReadonlyMap<string, NameForm>
  previous?: Pick<GameData, `schedule`>
  /** The last Puzzle whose Answer the previous schedule keeps */
  keepThrough: number
  /**
   * Cryptographically random, so no one can work out the schedule from the
   * pool
   */
  randomInt: (max: number) => number
}): GameData => {
  const candidatesByOtt = new Map(
    candidates.map(candidate => [candidate.ott, candidate]),
  )
  const sitelinksOf = (ott: number): number =>
    candidatesByOtt.get(ott)?.sitelinks ?? 0
  const accepted = dropRedundantNamesakes(
    tree,
    verdicts.filter((verdict): verdict is AcceptedVerdict => verdict.accept),
    sitelinksOf,
  )
  const subtree = induceSubtree(tree, node => accepted.has(tree.otts[node]!))
  // In the Game tree's order
  const guessPool = [...subtree.otts]
    .map(ott => accepted.get(ott))
    .filter(verdict => verdict !== undefined)
  const displayNames = disambiguate(guessPool)
  const gameTree = toGameTree(subtree, displayNames)
  const schedule = scheduleAnswers({
    pool: guessPool
      .filter(
        ({ ott, answer }) =>
          answer && isWellKnownEnough(candidatesByOtt.get(ott)),
      )
      .map(({ ott }) => ott),
    previous: previous?.schedule ?? [],
    keepThrough,
    isGuessable: ott => displayNames.has(ott),
    randomInt,
  })
  return {
    tree: gameTree,
    aliases: listUniqueAliases(guessPool),
    capitalizedNames: guessPool
      .filter(
        verdict =>
          !isScientificDisplayName(verdict) &&
          casing.get(verdict.displayName) === true,
      )
      .map(({ ott }) => ott),
    scientificNames: guessPool
      .filter(isScientificDisplayName)
      .map(({ ott }) => ott),
    collectiveNames: guessPool
      .filter(
        verdict =>
          !isScientificDisplayName(verdict) &&
          nameForms.get(verdict.displayName) === `collective`,
      )
      .map(({ ott }) => ott),
    species: guessPool
      .filter(({ ott }) => isSpecies(candidatesByOtt.get(ott)))
      .map(({ ott }) => ott),
    examples: listGroupExamples(gameTree, {
      sitelinksOf,
      isSpecies: ott => isSpecies(candidatesByOtt.get(ott)),
    }),
    articles: guessPool
      .map(({ ott }): [number, string] => [
        ott,
        findArticle(ott, candidatesByOtt, articles),
      ])
      .filter(([, article]) => article),
    answers: describeAnswers(
      tree,
      [...new Set(schedule)].toSorted((first, second) => first - second),
      displayNames,
      candidatesByOtt,
      accepted,
      articles,
    ),
    schedule,
  }
}

/**
 * The aliases of the Guess pool that the game's data leaves out because they
 * repeat another Clade's Display name or alias, each with the names of the
 * Clades that have it as either
 */
export const listDroppedAliases = (
  verdicts: Verdict[],
  data: Pick<GameData, `tree` | `aliases`>,
): { alias: string; clades: string[] }[] => {
  const namesByOtt = new Map(
    data.tree.otts.map((ott, node) => [ott, data.tree.names[node]!]),
  )
  const pool = verdicts.filter(
    (verdict): verdict is AcceptedVerdict =>
      verdict.accept && namesByOtt.has(verdict.ott),
  )
  const kept = new Map(
    data.aliases.map(([ott, aliases]) => [
      ott,
      new Set(aliases.map(alias => toNameKey(alias))),
    ]),
  )
  const cladesByName = new Map<string, Set<string>>()
  const addClade = (key: string, ott: number): void => {
    cladesByName.set(
      key,
      (cladesByName.get(key) ?? new Set()).add(namesByOtt.get(ott)!),
    )
  }
  for (const { ott, displayName } of pool) {
    addClade(toNameKey(displayName), ott)
  }
  const dropped = new Set<string>()
  for (const { ott, displayName, aliases } of pool) {
    for (const alias of aliases) {
      const key = toNameKey(alias)
      if (key && key !== toNameKey(displayName) && !kept.get(ott)?.has(key)) {
        dropped.add(key)
        addClade(key, ott)
      }
    }
  }
  return [...dropped]
    .toSorted((first, second) => first.localeCompare(second))
    .map(alias => ({ alias, clades: [...cladesByName.get(alias)!] }))
}

/**
 * Whether a Clade marked as an Answer is known well enough to schedule. Naming
 * a species takes knowing it exists, so a species must be famous, like the
 * tiger or the red panda. A group is guessable by closing in on it
 */
const isWellKnownEnough = (candidate: Candidate | undefined): boolean =>
  !isSpecies(candidate) || candidate.sitelinks >= MIN_SPECIES_SITELINKS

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
 * Keeps the best known of each set of Clades whose Display names match, or
 * differ only as singular and plural, where one contains another, such as
 * Celery for both the species and its genus, or Pig and Pigs. It also keeps
 * the best known where they share a scientific name, such as a species the
 * Dated tree holds under two spellings. The Clade kept in a dropped one's
 * place takes its Display name as an alias, and its mark as an Answer. Namesakes that are different taxa
 * apart in the tree, such as two unrelated robins, stay
 */
const dropRedundantNamesakes = (
  tree: DatedTree,
  verdicts: AcceptedVerdict[],
  sitelinksOf: (ott: number) => number,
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
  const inheritedNames = new Map<number, string[]>()
  const inheritedAnswers = new Set<number>()
  for (const namesakes of groupNamesakes(verdicts)) {
    const ranked = namesakes.toSorted(
      (first, second) => sitelinksOf(second.ott) - sitelinksOf(first.ott),
    )
    for (const [index, verdict] of ranked.entries()) {
      const repeated = ranked
        .slice(0, index)
        .find(
          kept =>
            !dropped.has(kept.ott) &&
            (kept.taxonName === verdict.taxonName ||
              contains(kept.ott, verdict.ott) ||
              contains(verdict.ott, kept.ott)),
        )
      if (repeated) {
        dropped.add(verdict.ott)
        inheritedNames.set(repeated.ott, [
          ...(inheritedNames.get(repeated.ott) ?? []),
          verdict.displayName,
        ])
        if (verdict.answer) {
          inheritedAnswers.add(repeated.ott)
        }
      }
    }
  }
  return new Map(
    verdicts
      .filter(({ ott }) => !dropped.has(ott))
      .map(verdict => [
        verdict.ott,
        inheritedNames.has(verdict.ott)
          ? {
              ...verdict,
              aliases: [
                ...verdict.aliases,
                ...inheritedNames.get(verdict.ott)!,
              ],
              answer: verdict.answer || inheritedAnswers.has(verdict.ott),
            }
          : verdict,
      ]),
  )
}

/**
 * Groups the Verdicts whose Display names match, ignoring case, or differ only
 * as singular and plural
 */
const groupNamesakes = (verdicts: AcceptedVerdict[]): AcceptedVerdict[][] => {
  const verdictsByName = Map.groupBy(verdicts, ({ displayName }) =>
    toNameKey(displayName),
  )
  const grouped = new Set<string>()
  const groups: AcceptedVerdict[][] = []
  for (const name of verdictsByName.keys()) {
    if (grouped.has(name)) {
      continue
    }
    const group: AcceptedVerdict[] = []
    const pending = [name]
    grouped.add(name)
    while (pending.length > 0) {
      const current = pending.pop()!
      group.push(...verdictsByName.get(current)!)
      for (const spelling of spellings(current)) {
        if (verdictsByName.has(spelling) && !grouped.has(spelling)) {
          grouped.add(spelling)
          pending.push(spelling)
        }
      }
    }
    groups.push(group)
  }
  return groups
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
  candidatesByOtt: ReadonlyMap<number, Candidate>,
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
  articles: ReadonlyMap<number, string>,
): GameData[`answers`] => {
  const photos = choosePhotos(
    tree,
    answerOtts,
    displayNames,
    candidatesByOtt.values().toArray(),
  )
  return answerOtts.map((ott): GameData[`answers`][number] => {
    const candidate = candidatesByOtt.get(ott)
    return {
      ott,
      photo: photos.get(ott) ?? null,
      article: findArticle(ott, candidatesByOtt, articles),
      taxonName: writeRealTaxonName(
        candidate?.taxonName ?? verdicts.get(ott)!.taxonName,
      ),
      rank: candidate?.rank ?? ``,
    }
  })
}

/**
 * The Clade's English Wikipedia article: its Candidate's, or else the one its
 * names lead to, or an empty string
 */
const findArticle = (
  ott: number,
  candidatesByOtt: ReadonlyMap<number, Candidate>,
  articles: ReadonlyMap<number, string>,
): string =>
  [candidatesByOtt.get(ott)?.article, articles.get(ott)].find(Boolean) ?? ``

/** The scientific name, or an empty string for one the pipeline made up */
const writeRealTaxonName = (taxonName: string): string =>
  isMadeUpName(taxonName) ? `` : taxonName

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
  for (const { ott, photo, taxonName } of members) {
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
          // A member outside the Guess pool has no reviewed common name
          member: displayNames.get(ott) ?? taxonName,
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
const disambiguate = (verdicts: AcceptedVerdict[]): Map<number, string> => {
  const counts = new Map<string, number>()
  for (const { displayName } of verdicts) {
    const key = toNameKey(displayName)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return new Map(
    verdicts.map(({ ott, displayName, taxonName }) => [
      ott,
      counts.get(toNameKey(displayName))! > 1
        ? `${displayName} (${taxonName})`
        : displayName,
    ]),
  )
}

/**
 * Keeps the aliases that mean one Clade, and drops any that repeats a display
 * name before disambiguation, so typing a name never means two things
 */
const listUniqueAliases = (
  verdicts: AcceptedVerdict[],
): [number, string[]][] => {
  const taken = new Set(
    verdicts.map(({ displayName }) => toNameKey(displayName)),
  )
  const owners = new Map<string, Set<number>>()
  for (const { ott, aliases } of verdicts) {
    for (const alias of aliases) {
      const key = toNameKey(alias)
      owners.set(key, (owners.get(key) ?? new Set()).add(ott))
    }
  }
  return verdicts
    .map(({ ott, aliases: allAliases }): [number, string[]] => {
      const seen = new Set<string>()
      const aliases = allAliases.filter(alias => {
        const key = toNameKey(alias)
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

/**
 * The key that decides when two names are the same name: trimmed and
 * lowercased
 */
const toNameKey = (name: string): string => name.trim().toLowerCase()

/**
 * Starts the name with a capital letter, as Display names do, so the names
 * players see are capitalized alike
 */
const capitalize = (name: string): string =>
  name.charAt(0).toLocaleUpperCase(`en`) + name.slice(1)

/**
 * The fewest Wikimedia sites covering a species Answer. Species with fewer,
 * such as the okapi and the shoebill, stay guessable but aren't Answers
 */
const MIN_SPECIES_SITELINKS = 100
