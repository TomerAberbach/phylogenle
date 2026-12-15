import type { GameData, Photo } from '../app/game/game.ts'
import { computeDepths, indexNodesByOtt } from '../app/game/tree.ts'
import type { GameTree } from '../app/game/tree.ts'
import { spellings } from '../app/puzzle/spellings.ts'
import { scheduleAnswers } from './answer-schedule.ts'
import { lostTrial } from './answer-trials.ts'
import type { AnswerTrial } from './answer-trials.ts'
import type { SavedExplanation } from './explanations.ts'
import { rankByFame } from './fame.ts'
import { isSpecies } from './names/candidates.ts'
import type { Candidate } from './names/candidates.ts'
import { writeRealTaxonName } from './names/gaps.ts'
import type { NameGrammar } from './names/name-grammar.ts'
import { isScientificDisplayName } from './names/verdicts.ts'
import type { AcceptedVerdict, Verdict } from './names/verdicts.ts'
import { induceSubtree, isAncestor } from './tree/dated-tree.ts'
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
  articleSitelinks = new Map(),
  grammar = new Map(),
  answerFacts = new Map(),
  explanations = new Map(),
  trials = new Map(),
  overrideAnswers = new Map(),
  taxonLineages = new Map(),
  previous,
  keepThrough,
  servedThrough = keepThrough,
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
   * The sitelinks of those articles, by OTT, which say how well known a
   * Candidate without an item is
   */
  articleSitelinks?: ReadonlyMap<number, number>
  /** How each English Display name reads mid-sentence, by name */
  grammar?: ReadonlyMap<string, NameGrammar>
  /** Each Answer's Answer facts, by OTT */
  answerFacts?: ReadonlyMap<number, string[]>
  /** How each possible Answer's trial went, by OTT */
  trials?: ReadonlyMap<number, AnswerTrial>
  /**
   * The marks as Answers decided by hand, by OTT. A mark of yes outranks a lost
   * Trial and a Clade's breadth
   */
  overrideAnswers?: ReadonlyMap<number, boolean>
  /** Each Clade's Explanation, by OTT */
  explanations?: ReadonlyMap<number, SavedExplanation>
  /** The OTTs of the taxonomy's groups each taxon is in, by its OTT */
  taxonLineages?: ReadonlyMap<number, number[]>
  previous?: Pick<GameData, `schedule` | `deployBefore`>
  /** The last Puzzle whose Answer the previous schedule keeps */
  keepThrough: number
  /**
   * The last Puzzle that may be served before the data deploys, through which
   * it keeps even an Answer barred from the Answer pool
   */
  servedThrough?: number
  /**
   * Cryptographically random, so no one can work out the schedule from the
   * pool
   */
  randomInt: (max: number) => number
}): { data: GameData; droppedAliases: DroppedAlias[] } => {
  const candidatesByOtt = new Map(
    candidates.map(candidate => [candidate.ott, candidate]),
  )
  const sitelinksOf = (ott: number): number =>
    candidatesByOtt.get(ott)?.sitelinks ?? 0
  // An item for a synonym can have few sitelinks beside its article's item
  const knownnessOf = (ott: number): number =>
    Math.max(sitelinksOf(ott), articleSitelinks.get(ott) ?? 0)
  const accepted = dropRedundantNamesakes(
    tree,
    verdicts.filter((verdict): verdict is AcceptedVerdict => verdict.accept),
    knownnessOf,
    sitelinksOf,
    taxonLineages,
  )
  const subtree = induceSubtree(tree, node => accepted.has(tree.otts[node]!))
  // In the Game tree's order
  const guessPool = [...subtree.otts]
    .map(ott => accepted.get(ott))
    .filter(verdict => verdict !== undefined)
  const displayNames = disambiguate(guessPool)
  const scientificOtts = new Set(
    guessPool.filter(isScientificDisplayName).map(({ ott }) => ott),
  )
  const gameTree = toGameTree(subtree, displayNames)
  const gameNodesByOtt = indexNodesByOtt(gameTree.otts)
  const broadOtts = listBroadClades(gameTree)
  const plantOtts = listPlants(tree)
  const isBarred = (verdict: AcceptedVerdict): boolean =>
    overrideAnswers.get(verdict.ott) !== true &&
    (broadOtts.has(verdict.ott) || lostTrial(verdict, trials))
  const schedule = scheduleAnswers({
    pool: guessPool
      .filter(
        verdict =>
          verdict.answer &&
          overrideAnswers.get(verdict.ott) !== false &&
          isWellKnownEnough(
            candidatesByOtt.get(verdict.ott),
            knownnessOf(verdict.ott),
          ) &&
          !isBarred(verdict),
      )
      .map(({ ott }) => ott),
    previous: previous?.schedule ?? [],
    keepThrough,
    servedThrough,
    mustReplace: ott => {
      const verdict = accepted.get(ott)
      return verdict !== undefined && isBarred(verdict)
    },
    isGuessable: ott => displayNames.has(ott),
    isPlant: ott => plantOtts.has(ott),
    randomInt,
  })
  const { aliases, droppedAliases } = listUniqueAliases(guessPool, displayNames)
  const scheduled = [...new Set(schedule)].toSorted(
    (first, second) => first - second,
  )
  // Scientific names have no grammar
  const namesWithGrammar = guessPool
    .filter(verdict => !isScientificDisplayName(verdict))
    .map(({ ott, displayName }) => ({ ott, ...grammar.get(displayName) }))
  const listNamesOfForm = (form: NameGrammar[`form`]): number[] =>
    namesWithGrammar.filter(name => name.form === form).map(({ ott }) => ott)
  const bestKnown = gameTree.otts
    .filter(Boolean)
    .toSorted((first, second) => knownnessOf(second) - knownnessOf(first))
  const fame = rankByFame(gameTree, {
    sitelinksOf: knownnessOf,
    isSpecies: ott => isSpecies(candidatesByOtt.get(ott)),
    isScientific: ott => scientificOtts.has(ott),
  })
  const data: GameData = {
    tree: gameTree,
    aliases,
    capitalizedNames: namesWithGrammar
      .filter(({ isCapitalized }) => isCapitalized)
      .map(({ ott }) => ott),
    scientificNames: [...scientificOtts],
    collectiveNames: listNamesOfForm(`collective`),
    singularNames: listNamesOfForm(`singular`),
    massNames: listNamesOfForm(`mass`),
    members: namesWithGrammar.flatMap(({ ott, member }) =>
      member ? [[ott, member] as [number, string]] : [],
    ),
    species: guessPool
      .filter(({ ott }) => isSpecies(candidatesByOtt.get(ott)))
      .map(({ ott }) => ott),
    fame,
    bestKnown,
    articles: guessPool
      .map(({ ott }): [number, string] => [
        ott,
        findArticle(ott, candidatesByOtt, articles),
      ])
      .filter(([, article]) => article),
    explanations: illustrateExplanations(
      gameTree,
      gameNodesByOtt,
      explanations,
      bestKnown,
      ott => candidatesByOtt.get(ott)?.photo ?? ``,
    ),
    answers: describeAnswers(
      tree,
      scheduled,
      displayNames,
      candidatesByOtt,
      accepted,
      articles,
      answerFacts,
      ott =>
        listDisputedGroups(
          gameTree,
          gameNodesByOtt,
          ott,
          taxonLineages.get(ott) ?? [],
        ),
    ),
    schedule,
    deployBefore: findDeployDeadline(previous, schedule, {
      keepThrough,
      servedThrough,
    }),
  }
  return { data, droppedAliases }
}

/** The OTTs of the Clades that hold too many others to be Answers */
const listBroadClades = ({ parents, otts }: GameTree): Set<number> => {
  const cladesInside = otts.map(() => 0)
  // Children come after their parents
  for (let node = otts.length - 1; node > 0; node--) {
    cladesInside[parents[node]!]! += cladesInside[node]! + (otts[node] ? 1 : 0)
  }
  return new Set(
    otts.filter((ott, node) => ott && cladesInside[node]! >= BROAD_CLADE_SIZE),
  )
}

/** The fewest Clades of the Guess pool inside one too broad to be an Answer */
const BROAD_CLADE_SIZE = 300

/** The OTTs of Plants and every taxon inside it */
const listPlants = ({ parents, otts }: DatedTree): Set<number> => {
  const isPlantNode = new Uint8Array(parents.length)
  const plantOtts = new Set<number>()
  // Parents come before their children
  for (let node = 0; node < parents.length; node++) {
    if (otts[node] === PLANTS_OTT || isPlantNode[parents[node]!]) {
      isPlantNode[node] = 1
      plantOtts.add(otts[node]!)
    }
  }
  return plantOtts
}

/** Plantae, which the Guess pool calls Plants */
const PLANTS_OTT = 5_268_475

/**
 * The first Puzzle whose kept Answer the schedule replaces, now or in an earlier
 * build that may not have deployed yet, or null
 */
const findDeployDeadline = (
  previous: Pick<GameData, `schedule` | `deployBefore`> | undefined,
  schedule: number[],
  {
    keepThrough,
    servedThrough,
  }: { keepThrough: number; servedThrough: number },
): number | null => {
  const firstReplaced =
    previous?.schedule
      .slice(0, keepThrough)
      .findIndex((ott, index) => schedule[index] !== ott) ?? -1
  const pending = [
    firstReplaced === -1 ? null : firstReplaced + 1,
    previous?.deployBefore ?? null,
  ].filter(puzzle => puzzle !== null && puzzle >= servedThrough)
  return pending.length > 0 ? Math.min(...pending.map(Number)) : null
}

/**
 * Gives each Clade's Explanation its Photos: those of its photo members when
 * two or more are left, and otherwise the Clade's own, or else a lone
 * member's, or its best-known member's. Drops a member that's no longer inside
 * the Clade, that's inside another, or whose Photo repeats one. Leaves out an
 * Explanation written for another Display name
 */
const illustrateExplanations = (
  tree: GameTree,
  nodesByOtt: ReadonlyMap<number, number>,
  explanations: ReadonlyMap<number, SavedExplanation>,
  /** The Clades' OTTs, best known first */
  bestKnown: readonly number[],
  photoOf: (ott: number) => string,
): GameData[`explanations`] => {
  const depths = computeDepths(tree)
  const contains = (outer: number, inner: number): boolean =>
    outer !== inner &&
    isAncestor(tree, depths, nodesByOtt.get(outer)!, nodesByOtt.get(inner)!)
  const choosePhotoClades = (ott: number, photoMembers: number[]): number[] => {
    const inside = photoMembers.filter(
      member =>
        nodesByOtt.has(member) && photoOf(member) && contains(ott, member),
    )
    const members = new Map(
      inside
        .filter(member => !inside.some(other => contains(other, member)))
        .map(member => [photoOf(member), member]),
    )
      .values()
      .toArray()
    if (members.length >= 2) {
      return members
    }
    if (photoOf(ott)) {
      return [ott]
    }
    return members.length > 0
      ? members
      : bestKnown
          .values()
          .filter(other => photoOf(other) && contains(ott, other))
          .take(1)
          .toArray()
  }
  const illustrated: GameData[`explanations`] = []
  for (const [node, ott] of tree.otts.entries()) {
    const explanation = explanations.get(ott)
    if (explanation?.name === tree.names[node]) {
      const { sentence, shortText, photoMembers } = explanation!
      illustrated.push([
        ott,
        {
          sentence,
          shortText,
          photos: choosePhotoClades(ott, photoMembers).map(clade => ({
            ott: clade,
            file: photoOf(clade),
          })),
        },
      ])
    }
  }
  return illustrated
}

/** The Photo of each Clade in the Guess pool with its own, sorted by name */
export const listPhotos = (
  tree: GameTree,
  candidates: Pick<Candidate, `ott` | `photo`>[],
): [name: string, file: string][] => {
  const files = new Map(candidates.map(({ ott, photo }) => [ott, photo]))
  const photos: [string, string][] = []
  for (const [node, ott] of tree.otts.entries()) {
    const file = files.get(ott)
    if (file) {
      photos.push([tree.names[node]!, file])
    }
  }
  return photos.sort(([first], [second]) => first.localeCompare(second))
}

/**
 * The accepted Verdicts that may become Answers: those marked as Answers, and
 * their namesakes, since the game keeps only the best known of namesakes and
 * gives it the Answer of any it drops
 */
export const listPossibleAnswers = (
  verdicts: Iterable<Verdict>,
): AcceptedVerdict[] =>
  groupNamesakes(
    Iterator.from(verdicts)
      .filter((verdict): verdict is AcceptedVerdict => verdict.accept)
      .toArray(),
  )
    .filter(namesakes => namesakes.some(({ answer }) => answer))
    .flat()

/**
 * The possible Answers known well enough to schedule, each with only the aliases
 * that no accepted Clade but its namesakes has in the singular or the plural.
 * Typing another alias may mean that other Clade
 */
export const listSchedulable = (
  verdicts: Verdict[],
  candidates: ReadonlyMap<number, Candidate>,
  /** The sitelinks of the articles Candidates without one lead to, by OTT */
  articleSitelinks: ReadonlyMap<number, number>,
): AcceptedVerdict[] => {
  const isShared = createSharedNameTest(
    verdicts.filter((verdict): verdict is AcceptedVerdict => verdict.accept),
  )
  return listPossibleAnswers(verdicts)
    .filter(({ ott }) => {
      const candidate = candidates.get(ott)
      return isWellKnownEnough(
        candidate,
        Math.max(candidate?.sitelinks ?? 0, articleSitelinks.get(ott) ?? 0),
      )
    })
    .map(verdict => ({
      ...verdict,
      aliases: verdict.aliases.filter(alias => !isShared(alias, verdict.ott)),
    }))
}

/**
 * Returns a test of whether a Clade but the given one and its namesakes has a name,
 * in the singular or the plural
 */
const createSharedNameTest = (
  verdicts: AcceptedVerdict[],
): ((name: string, ott: number) => boolean) => {
  const groupsByOtt = new Map<number, AcceptedVerdict[]>()
  const groupsByName = new Map<string, Set<AcceptedVerdict[]>>()
  for (const group of groupNamesakes(verdicts)) {
    for (const { ott, displayName, aliases } of group) {
      groupsByOtt.set(ott, group)
      for (const key of [displayName, ...aliases].map(toNameKey)) {
        groupsByName.set(key, (groupsByName.get(key) ?? new Set()).add(group))
      }
    }
  }
  return (name, ott) =>
    spellings(name).some(spelling =>
      groupsByName
        .get(spelling)
        ?.values()
        .some(group => group !== groupsByOtt.get(ott)),
    )
}

/**
 * Whether a Clade marked as an Answer is known well enough to schedule. Naming
 * a species takes knowing it exists, so a species must be famous, like the
 * tiger or the red panda. A group is guessable by closing in on it.
 * `knownness` counts the sitelinks of the Clade's article, which can be more
 * than its item's
 */
const isWellKnownEnough = (
  candidate: Candidate | undefined,
  knownness: number,
): boolean => !isSpecies(candidate) || knownness >= MIN_SPECIES_SITELINKS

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
 * differ only as singular and plural, where the tree or the taxonomy puts one
 * in another, such as Celery for both the species and its genus, or Pig and
 * Pigs. It also keeps the best known where they share a scientific name, such
 * as a species the Dated tree holds under two spellings. The Clade kept in a
 * dropped one's place takes its names as aliases, and its mark as an Answer.
 * Other namesakes, such as two unrelated robins, stay. Leaves out the Verdicts
 * of Clades the tree lacks
 */
const dropRedundantNamesakes = (
  tree: DatedTree,
  verdicts: AcceptedVerdict[],
  knownnessOf: (ott: number) => number,
  sitelinksOf: (ott: number) => number,
  taxonLineages: ReadonlyMap<number, number[]>,
): Map<number, AcceptedVerdict> => {
  const nodesByOtt = indexNodesByOtt(tree.otts)
  // A Verdict outlives its Clade when the tree changes
  const inTree = verdicts.filter(({ ott }) => nodesByOtt.has(ott))
  const depths = computeDepths(tree)
  const contains = (ancestorOtt: number, ott: number): boolean => {
    const ancestor = nodesByOtt.get(ancestorOtt)!
    const node = nodesByOtt.get(ott)!
    // The tree can put a species beside its own genus
    return (
      isAncestor(tree, depths, ancestor, node) ||
      (taxonLineages.get(ott)?.includes(ancestorOtt) ?? false)
    )
  }
  const dropped = new Set<number>()
  const inheritedNames = new Map<number, string[]>()
  const inheritedAnswers = new Set<number>()
  for (const namesakes of groupNamesakes(inTree)) {
    const ranked = namesakes.toSorted(
      (first, second) =>
        knownnessOf(second.ott) - knownnessOf(first.ott) ||
        // A Clade without an item can share its namesake's article
        sitelinksOf(second.ott) - sitelinksOf(first.ott),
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
          ...verdict.aliases,
        ])
        if (verdict.answer) {
          inheritedAnswers.add(repeated.ott)
        }
      }
    }
  }
  return new Map(
    inTree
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
  answerFacts: ReadonlyMap<number, string[]>,
  disputedGroupsOf: (ott: number) => number[],
): GameData[`answers`] => {
  const photos = choosePhotos(
    tree,
    answerOtts,
    displayNames,
    verdicts,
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
      facts: answerFacts.get(ott) ?? [],
      disputedGroups: disputedGroupsOf(ott),
    }
  })
}

/**
 * The tree's Clades that a taxon's lineage in the taxonomy holds but that don't
 * hold it in the tree, as where a Broken taxon's Placement is only close
 */
const listDisputedGroups = (
  tree: GameTree,
  nodesByOtt: ReadonlyMap<number, number>,
  ott: number,
  lineage: readonly number[],
): number[] => {
  const holders = new Set<number>()
  for (
    let node = nodesByOtt.get(ott)!;
    node !== -1;
    node = tree.parents[node]!
  ) {
    holders.add(tree.otts[node]!)
  }
  return lineage.filter(group => nodesByOtt.has(group) && !holders.has(group))
}

/**
 * The Clade's English Wikipedia article: its Candidate's, or else the one its
 * names lead to, or an empty string
 */
export const findArticle = (
  ott: number,
  candidatesByOtt: ReadonlyMap<number, Pick<Candidate, `article`>>,
  articles: ReadonlyMap<number, string>,
): string =>
  [candidatesByOtt.get(ott)?.article, articles.get(ott)].find(Boolean) ?? ``

/**
 * Gives each Answer its own photo, or else the photo of its best-known member
 * by sitelinks, from the Guess pool when one there has a photo
 */
const choosePhotos = (
  tree: DatedTree,
  answerOtts: number[],
  displayNames: ReadonlyMap<number, string>,
  verdicts: ReadonlyMap<number, AcceptedVerdict>,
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
          member: displayNames.has(ott)
            ? {
                name: displayNames.get(ott)!,
                isScientific: isScientificDisplayName(verdicts.get(ott)!),
              }
            : { name: taxonName, isScientific: true },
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
 * name before disambiguation, so typing a name never means two things. Lists
 * each alias it drops with the names of the Clades that have it as a Display
 * name or alias, by their `displayNames`
 */
const listUniqueAliases = (
  verdicts: AcceptedVerdict[],
  displayNames: ReadonlyMap<number, string>,
): { aliases: GameData[`aliases`]; droppedAliases: DroppedAlias[] } => {
  const owners = new Map<string, Set<number>>()
  const own = (key: string, ott: number): void => {
    owners.set(key, (owners.get(key) ?? new Set()).add(ott))
  }
  for (const { ott, displayName, aliases } of verdicts) {
    own(toNameKey(displayName), ott)
    for (const alias of aliases) {
      own(toNameKey(alias), ott)
    }
  }
  const taken = new Set(
    verdicts.map(({ displayName }) => toNameKey(displayName)),
  )
  const dropped = new Set<string>()
  const aliases = verdicts
    .map(({ ott, displayName, aliases: allAliases }): [number, string[]] => {
      const seen = new Set<string>([toNameKey(displayName)])
      const kept = allAliases.filter(alias => {
        const key = toNameKey(alias)
        if (key === `` || seen.has(key)) {
          return false
        }
        seen.add(key)
        if (taken.has(key) || owners.get(key)!.size > 1) {
          dropped.add(key)
          return false
        }
        return true
      })
      return [ott, kept.map(alias => capitalize(alias.trim()))]
    })
    .filter(([, kept]) => kept.length > 0)
  return {
    aliases,
    droppedAliases: [...dropped]
      .toSorted((first, second) => first.localeCompare(second))
      .map(alias => ({
        alias,
        clades: [...owners.get(alias)!].map(ott => displayNames.get(ott)!),
      })),
  }
}

/**
 * An alias the game's data leaves out because it repeats another Clade's
 * Display name or alias, with the names of the Clades that have it
 */
export type DroppedAlias = { alias: string; clades: string[] }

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
