import { countTips, indexNodesByOtt } from '../../app/game/tree.ts'
import type { DatedTree } from '../tree/dated-tree.ts'
import type { ReviewedTaxonName } from './reviewed-taxon-names.ts'

/**
 * Builds a Candidate for each node of the Dated tree with a Wikidata item or a
 * Suggested name, best known first
 */
export const buildCandidates = ({
  tree,
  commonNames,
  taxa,
  sitelinks,
  suggestedNames = [],
  displayNames = new Map(),
  reviewedTaxonNames = [],
}: {
  tree: DatedTree
  /** Each row is an item and one of its English common names */
  commonNames: { item: string; name: string }[]
  taxa: WikidataTaxon[]
  /** By Wikidata item */
  sitelinks: ReadonlyMap<string, number>
  /**
   * Names Claude suggested for nodes, which come after Wikidata's. A node with
   * one and no Wikidata item is a Candidate without an item
   */
  suggestedNames?: { ott: number; name: string }[]
  /**
   * The Display names of accepted Verdicts, by OTT, which name the examples.
   * Other examples go by their scientific names, so a Wikidata name no review
   * has checked, which may be vandalized, never reaches a prompt
   */
  displayNames?: ReadonlyMap<number, string>
  /**
   * The scientific names, ranks, and articles to use in place of Wikidata's,
   * which anyone can edit, so no step after this one reads a vandalized one
   */
  reviewedTaxonNames?: ReviewedTaxonName[]
}): Candidate[] => {
  const reviewedByOtt = new Map(
    reviewedTaxonNames.map(reviewed => [reviewed.ott, reviewed]),
  )
  const nodesByOtt = indexNodesByOtt(tree.otts)
  const speciesCounts = countTips(tree)
  const namesByItem = Map.groupBy(commonNames, ({ item }) => item)
  const suggestedByOtt = Map.groupBy(suggestedNames, ({ ott }) => ott)
  const ottsWithItems = new Set(taxa.map(({ ott }) => ott))
  const itemlessTaxa = suggestedByOtt
    .keys()
    .filter(ott => !ottsWithItems.has(ott))
    .map(ott => ({ taxon: itemlessTaxon(ott), items: [] }))

  const candidates: Candidate[] = []
  for (const { taxon, items } of [
    ...mergeTaxaByOtt(taxa, sitelinks),
    ...itemlessTaxa,
  ]) {
    const node = nodesByOtt.get(taxon.ott)
    if (node === undefined) {
      continue
    }
    const reviewed = reviewedByOtt.get(taxon.ott)
    const taxonName =
      reviewed?.taxonName ?? (taxon.taxonName || tree.names[node]!)
    const names = collectNames(
      items,
      namesByItem,
      suggestedByOtt.get(taxon.ott) ?? [],
      // With Wikidata's scientific name, which a reviewed one may replace
      [taxonName, taxon.taxonName],
    )
    const speciesCount = speciesCounts[node]!
    // A tip with no common name has nothing a player would type
    if (names.length === 0 && speciesCount === 1) {
      continue
    }
    candidates.push({
      ott: taxon.ott,
      names,
      taxonName,
      rank: reviewed?.rank ?? taxon.rank,
      article: reviewed?.article ?? taxon.article,
      photo: taxon.photo,
      sitelinks: sitelinks.get(taxon.item) ?? 0,
      age: tree.ages[node]!,
      speciesCount,
      lineage: readLineage(tree, node),
      sharedNames: [],
      examples: [],
    })
  }

  findSharedNames(candidates)
  candidates.sort(
    (first, second) =>
      second.sitelinks - first.sitelinks || first.ott - second.ott,
  )
  listExamples(tree, nodesByOtt, candidates, displayNames)
  return candidates
}

/**
 * Wikidata can list a property more than once, so a taxon can span rows, and
 * several items can share an OTT, such as a taxon and the item for its common
 * name. Each OTT takes its best-known item's properties, filling in the rest
 * from its other items, and lists its items best known first
 */
const mergeTaxaByOtt = (
  taxa: WikidataTaxon[],
  sitelinks: ReadonlyMap<string, number>,
): Iterable<{ taxon: WikidataTaxon; items: WikidataTaxon[] }> => {
  const links = ({ item }: WikidataTaxon) => sitelinks.get(item) ?? 0
  const itemsByOtt = new Map<number, Map<string, WikidataTaxon>>()
  for (const row of taxa) {
    const items = itemsByOtt.get(row.ott) ?? new Map<string, WikidataTaxon>()
    itemsByOtt.set(row.ott, items)
    const item = items.get(row.item)
    if (item) {
      fillTaxon(item, row)
    } else {
      items.set(row.item, { ...row })
    }
  }
  return itemsByOtt.values().map(itemsOfOtt => {
    const items = itemsOfOtt
      .values()
      .toArray()
      .sort(
        (first, second) =>
          links(second) - links(first) || first.item.localeCompare(second.item),
      )
    const taxon = { ...items[0]! }
    for (const item of items.slice(1)) {
      fillTaxon(taxon, item)
    }
    return { taxon, items }
  })
}

const fillTaxon = (taxon: WikidataTaxon, other: WikidataTaxon): void => {
  taxon.label ||= other.label
  taxon.taxonName ||= other.taxonName
  taxon.rank ||= other.rank
  taxon.article ||= other.article
  taxon.photo ||= other.photo
}

const itemlessTaxon = (ott: number): WikidataTaxon => ({
  item: ``,
  ott,
  label: ``,
  taxonName: ``,
  rank: ``,
  article: ``,
  photo: ``,
})

/**
 * The English common names of a taxon's items, their labels, and their
 * articles' titles, then its Suggested names, without the scientific name
 */
const collectNames = (
  items: WikidataTaxon[],
  namesByItem: ReadonlyMap<string, { item: string; name: string }[]>,
  suggestedNames: { name: string }[],
  taxonNames: string[],
): string[] =>
  distinctNames(
    [
      ...items.flatMap(item => [
        ...(namesByItem.get(item.item) ?? []).map(({ name }) => name),
        item.label,
        readArticleName(item.article),
      ]),
      ...suggestedNames.map(({ name }) => name),
    ],
    taxonNames,
  )

/**
 * Reads the taxon's name from an article title, such as `Robin` from
 * `Robin_(bird)`
 */
const readArticleName = (article: string): string =>
  article
    .replaceAll(`_`, ` `)
    .replace(/ \([^)]*\)$/u, ``)
    .trim()

/**
 * Drops blanks, the scientific names, and repeats that differ only in case,
 * keeping the first spelling
 */
const distinctNames = (names: string[], taxonNames: string[]): string[] => {
  const seen = new Set([...taxonNames.map(name => name.toLowerCase()), ``])
  const distinct: string[] = []
  for (const name of names) {
    const trimmed = name.trim()
    if (!seen.has(trimmed.toLowerCase())) {
      seen.add(trimmed.toLowerCase())
      distinct.push(trimmed)
    }
  }
  return distinct
}

const readLineage = (tree: DatedTree, node: number): string[] => {
  const lineage: string[] = []
  for (
    let ancestor = tree.parents[node]!;
    ancestor !== -1 && lineage.length < LINEAGE_LENGTH;
    ancestor = tree.parents[ancestor]!
  ) {
    if (tree.names[ancestor]) {
      lineage.push(tree.names[ancestor]!)
    }
  }
  return lineage
}

const LINEAGE_LENGTH = 5

/**
 * Lists, on each Candidate, the other Candidates that share one of its names
 */
const findSharedNames = (candidates: Candidate[]): void => {
  const ottsByName = new Map<string, Set<number>>()
  for (const { ott, names } of candidates) {
    for (const name of names) {
      const key = name.toLowerCase()
      ottsByName.set(key, (ottsByName.get(key) ?? new Set()).add(ott))
    }
  }
  const taxonNames = new Map(
    candidates.map(({ ott, taxonName }) => [ott, taxonName]),
  )
  for (const candidate of candidates) {
    const others = new Set<string>()
    for (const name of candidate.names) {
      for (const ott of ottsByName.get(name.toLowerCase())!) {
        if (ott !== candidate.ott) {
          others.add(taxonNames.get(ott)!)
        }
      }
    }
    candidate.sharedNames = [...others]
  }
}

/**
 * Lists, on each Candidate, the best-known Candidates inside it, by their
 * `displayNames` or else their scientific names. Expects the Candidates best
 * known first
 */
const listExamples = (
  tree: DatedTree,
  nodesByOtt: ReadonlyMap<number, number>,
  candidates: Candidate[],
  displayNames: ReadonlyMap<number, string>,
): void => {
  const byNode = new Map<number, Candidate>()
  for (const candidate of candidates) {
    byNode.set(nodesByOtt.get(candidate.ott)!, candidate)
  }
  for (const candidate of candidates) {
    const candidateNode = nodesByOtt.get(candidate.ott)!
    const example = displayNames.get(candidate.ott) ?? candidate.taxonName
    for (
      let node = tree.parents[candidateNode]!;
      node !== -1;
      node = tree.parents[node]!
    ) {
      const ancestor = byNode.get(node)
      if (ancestor && ancestor.examples.length < EXAMPLE_COUNT) {
        ancestor.examples.push(example)
      }
    }
  }
}

const EXAMPLE_COUNT = 5

/**
 * A node of the Dated tree, with its English names from Wikidata and
 * Wikipedia, waiting for a Verdict
 */
export type Candidate = {
  ott: number
  /**
   * English common names, from Wikidata's common names, its label, and the
   * English Wikipedia article's title, without the scientific name
   */
  names: string[]
  taxonName: string
  rank: string
  /** The English Wikipedia article's title, with underscores */
  article: string
  /** The Wikimedia Commons file name of a photo */
  photo: string
  /**
   * How many Wikimedia sites have a page on it, a measure of how well known
   * it is
   */
  sitelinks: number
  age: number
  /** How many species the Dated tree has in it */
  speciesCount: number
  /** The scientific names of the nearest named ancestors, nearest first */
  lineage: string[]
  /** The scientific names of other Candidates that share one of its names */
  sharedNames: string[]
  /**
   * The best-known Candidates inside it, by an accepted Display name or else
   * the scientific name, which show what it holds
   */
  examples: string[]
}

/** A row of Wikidata's details of a taxon, one item's for one OTT */
export type WikidataTaxon = {
  item: string
  ott: number
  label: string
  taxonName: string
  rank: string
  article: string
  photo: string
}

/** Whether the Candidate is a species, or a taxon below one */
export const isSpecies = (
  candidate: Candidate | undefined,
): candidate is Candidate =>
  candidate !== undefined && SPECIES_RANKS.has(candidate.rank)

/** The ranks of species and the taxa below them */
const SPECIES_RANKS: ReadonlySet<string> = new Set([`species`, `subspecies`])
