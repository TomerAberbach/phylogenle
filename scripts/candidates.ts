import type { DatedTree } from './dated-tree.ts'

// A clade of the dated tree, with the English names Wikidata and Wikipedia
// give it, waiting for a Verdict
export type Candidate = {
  ott: number
  // The Wikidata item, such as `Q140`
  item: string
  // English common names, from Wikidata's common names, its label, and the
  // English Wikipedia article's title, without the scientific name
  names: string[]
  taxonName: string
  rank: string
  // The English Wikipedia article's title, with underscores
  article: string
  // The Wikimedia Commons file name of an image
  image: string
  // How many Wikimedia sites have a page on it, a measure of how well known
  // it is
  sitelinks: number
  age: number
  species: number
  // The scientific names of the nearest named ancestors, nearest first
  lineage: string[]
  // The scientific names of other Candidates that share one of its names
  sharedNames: string[]
  // How many species outside the taxon its node holds, for a taxon the
  // synthesis found non-monophyletic or whose label the dated tree lost
  intruders: number
}

type WikidataTaxon = {
  item: string
  ott: number
  label: string
  taxonName: string
  rank: string
  article: string
  image: string
}

const LINEAGE_LENGTH = 5

export const buildCandidates = ({
  tree,
  intruders,
  commonNames,
  taxa,
  sitelinks,
}: {
  tree: DatedTree
  intruders: ReadonlyMap<number, number>
  // Each row is an item and one of its English common names
  commonNames: { item: string; name: string }[]
  taxa: WikidataTaxon[]
  // By Wikidata item
  sitelinks: ReadonlyMap<string, number>
}): Candidate[] => {
  const nodesByOtt = new Map<number, number>()
  for (const [node, ott] of tree.otts.entries()) {
    if (ott) {
      nodesByOtt.set(ott, node)
    }
  }
  const speciesCounts = countSpecies(tree)
  const namesByItem = groupBy(commonNames, ({ item }) => item)

  // Wikidata can list a property more than once, so a taxon can span rows, and
  // two items can share an OTT. Each OTT keeps its best-known item
  const taxaByOtt = new Map<number, WikidataTaxon>()
  for (const taxon of taxa) {
    const kept = taxaByOtt.get(taxon.ott)
    if (!kept) {
      taxaByOtt.set(taxon.ott, { ...taxon })
    } else if (kept.item === taxon.item) {
      kept.taxonName ||= taxon.taxonName
      kept.rank ||= taxon.rank
      kept.article ||= taxon.article
      kept.image ||= taxon.image
    } else if (
      (sitelinks.get(taxon.item) ?? 0) > (sitelinks.get(kept.item) ?? 0)
    ) {
      taxaByOtt.set(taxon.ott, { ...taxon })
    }
  }

  const candidates: Candidate[] = []
  for (const taxon of taxaByOtt.values()) {
    const node = nodesByOtt.get(taxon.ott)
    if (node === undefined) {
      continue
    }
    const taxonName = taxon.taxonName || tree.names[node]!
    const names = distinctNames(
      [
        ...(namesByItem.get(taxon.item) ?? []).map(({ name }) => name),
        taxon.label,
        readArticleName(taxon.article),
      ],
      taxonName,
    )
    const species = speciesCounts[node]!
    // A tip with no common name has nothing a player would type
    if (names.length === 0 && species === 1) {
      continue
    }
    candidates.push({
      ott: taxon.ott,
      item: taxon.item,
      names,
      taxonName,
      rank: taxon.rank,
      article: taxon.article,
      image: taxon.image,
      sitelinks: sitelinks.get(taxon.item) ?? 0,
      age: tree.ages[node]!,
      species,
      lineage: readLineage(tree, node),
      sharedNames: [],
      intruders: intruders.get(taxon.ott) ?? 0,
    })
  }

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

  return candidates.sort(
    (first, second) =>
      second.sitelinks - first.sitelinks || first.ott - second.ott,
  )
}

const countSpecies = (tree: DatedTree): Uint32Array => {
  const counts = new Uint32Array(tree.parents.length)
  for (let node = tree.parents.length - 1; node >= 0; node--) {
    if (counts[node] === 0) {
      counts[node] = 1
    }
    const parent = tree.parents[node]!
    if (parent !== -1) {
      counts[parent]! += counts[node]!
    }
  }
  return counts
}

const groupBy = <T>(values: T[], key: (value: T) => string) => {
  const groups = new Map<string, T[]>()
  for (const value of values) {
    const group = groups.get(key(value))
    if (group) {
      group.push(value)
    } else {
      groups.set(key(value), [value])
    }
  }
  return groups
}

// An article title such as `Robin_(bird)` names the taxon `Robin`
const readArticleName = (article: string): string =>
  article
    .replaceAll(`_`, ` `)
    .replace(/ \([^)]*\)$/u, ``)
    .trim()

// Drops blanks, the scientific name, and repeats that differ only in case,
// keeping the first spelling
const distinctNames = (names: string[], taxonName: string): string[] => {
  const seen = new Set([taxonName.toLowerCase(), ``])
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
