import {
  appendSavedStatements,
  readSavedStatements,
} from '../files/data-files.ts'
import { queryMissing } from './query-missing.ts'
import type { Statement } from './query-missing.ts'
import { forEachQueryBatch, querySparql } from './sparql.ts'

/** Every English common name of an item with an Open Tree Taxonomy ID */
export const fetchAllCommonNames = async (): Promise<WikidataCommonName[]> =>
  toCommonNames(
    await querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ?item wdt:P9157 ?ott ;
        wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`),
  )

/**
 * The English common names of items linked to OTTs, one batch of
 * `forEachQueryBatch`, each with the linked OTT
 */
export const fetchLinkedCommonNames = async (
  links: readonly ItemOtt[],
): Promise<WikidataCommonName[]> =>
  toCommonNames(
    await querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ${bindLinks(links)}
      ?item wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`),
  )

const toCommonNames = (rows: string[][]): WikidataCommonName[] =>
  rows.map(([item, ott, name]) => ({
    item: item!,
    ott: Number(ott),
    name: name!,
  }))

/**
 * The details of the items with the OTTs, or of the items linked to OTTs, one
 * batch of `forEachQueryBatch` of either
 */
export const fetchTaxonDetails = async (
  bound: { otts: readonly number[] } | { links: readonly ItemOtt[] },
): Promise<WikidataTaxon[]> => {
  const rows = await querySparql(`
    SELECT ?item ?ott ?label ?taxonName ?rank ?article ?image WHERE {
      ${`otts` in bound ? bindOtts(bound.otts) : bindLinks(bound.links)}
      OPTIONAL { ?item rdfs:label ?label . FILTER(LANG(?label) = "en") }
      OPTIONAL { ?item wdt:P225 ?taxonName }
      OPTIONAL { ?item wdt:P105 ?rank }
      OPTIONAL {
        ?article schema:about ?item ;
          schema:isPartOf <https://en.wikipedia.org/> .
      }
      OPTIONAL { ?item wdt:P18 ?image }
    }`)
  await labelRanks(rows.map(row => row[4]!))
  return rows.map(([item, ott, label, taxonName, rank, article, image]) => ({
    item: item!,
    ott: Number(ott),
    label: label!,
    taxonName: taxonName!,
    rank: rankLabels.get(rank!) ?? ``,
    article: article!,
    photo: image!,
  }))
}

/** The items with the OTTs, each with its OTT */
export const findItemsByOtt = (otts: string[]): Promise<Statement[]> =>
  queryStatements(`otts`, `P9157`, { values: otts })

/**
 * The items with the OTTs that have an English Wikipedia article, each with
 * its OTT
 */
export const findItemsWithArticles = (otts: string[]): Promise<Statement[]> =>
  queryStatements(
    `articles`,
    `P9157`,
    { values: otts },
    `?article schema:about ?item ;
        schema:isPartOf <https://en.wikipedia.org/> .`,
  )

/**
 * The items without an OTT whose statement of `property`, another taxonomy's
 * ID, is one of the IDs, each with its ID
 */
export const findOttlessItemsBySourceId = (
  property: string,
  ids: string[],
): Promise<Statement[]> =>
  queryStatements(
    `source-ids-${property}`,
    property,
    { values: ids },
    `FILTER NOT EXISTS { ?item wdt:P9157 [] }`,
  )

/** The scientific names of the items, each with its item */
export const fetchTaxonNames = (items: string[]): Promise<Statement[]> =>
  queryStatements(`taxon-names`, `P225`, { items })

/**
 * Every item for a common name, such as "snake", that has no OTT, with each
 * taxon it names and that taxon's OTT, if it has one
 */
export const fetchCommonNameTaxa = async (): Promise<
  { item: string; taxon: string; ott: number | undefined }[]
> =>
  (
    await querySparql(`
    SELECT ?item ?taxon ?ott WHERE {
      { ?item wdt:P13176 ?taxon } UNION { ?taxon wdt:P14067 ?item }
      OPTIONAL { ?taxon wdt:P9157 ?ott }
      FILTER NOT EXISTS { ?item wdt:P9157 [] }
    }`)
  ).map(([item, taxon, ott]) => ({
    item: item!,
    taxon: taxon!,
    ott: ott ? Number(ott) : undefined,
  }))

/**
 * How many Wikimedia sites have a page on each item, one batch of
 * `forEachQueryBatch`, by item
 */
export const fetchSitelinks = async (
  items: readonly string[],
): Promise<Map<string, number>> =>
  new Map(
    (
      await querySparql(`
    SELECT ?item ?sitelinks WHERE {
      VALUES ?item { ${formatItemValues(items)} }
      ?item wikibase:sitelinks ?sitelinks .
    }`)
    ).map(([item, count]) => [item!, Number(count)]),
  )

/** The items that are about organisms */
export const findOrganismItems = async (
  items: string[],
): Promise<Set<string>> => {
  const found = new Set<string>()
  await forEachQueryBatch(items, `Items`, async batch => {
    const rows = await querySparql(`
      SELECT DISTINCT ?item WHERE {
        VALUES ?item { ${formatItemValues(batch)} }
        VALUES ?class { ${formatItemValues(ORGANISM_CLASSES)} }
        ?item wdt:P31 ?class .
      }`)
    for (const [item] of rows) {
      found.add(item!)
    }
  })
  return found
}

/** A VALUES clause that binds the item with each OTT to it */
const bindOtts = (otts: readonly number[]): string => `
    VALUES ?ott { ${formatStringValues(otts.map(String))} }
    ?item wdt:P9157 ?ott .`

/** A VALUES clause that binds each item, such as `Q140`, to an OTT */
const bindLinks = (links: readonly ItemOtt[]): string =>
  `VALUES (?item ?ott) { ${links
    .map(({ item, ott }) => `(wd:${item} "${ott}")`)
    .join(` `)} }`

/**
 * Adds the English labels of the ranks that `rankLabels` lacks, and an empty
 * label for a rank without one, so each rank is queried once
 */
const labelRanks = async (ranks: string[]): Promise<void> => {
  // A rank can be a blank node, which has no item ID
  const items = [...new Set(ranks)].filter(
    rank => /^Q\d+$/u.test(rank) && !rankLabels.has(rank),
  )
  if (items.length === 0) {
    return
  }
  const rows = await querySparql(`
    SELECT ?rank ?label WHERE {
      VALUES ?rank { ${formatItemValues(items)} }
      ?rank rdfs:label ?label .
      FILTER(LANG(?label) = "en")
    }`)
  for (const item of items) {
    rankLabels.set(item, ``)
  }
  for (const [rank, label] of rows) {
    rankLabels.set(rank!, label!)
  }
}

/**
 * The statements of a property whose items or values are among the given
 * ones, each an item with its value. Asks Wikidata only about those that
 * `cacheName`'s saved answers lack
 */
const queryStatements = (
  cacheName: string,
  property: string,
  bound: { items: string[] } | { values: string[] },
  filter = ``,
): Promise<Statement[]> => {
  const [variable, keys, formatValues, keyIndex] =
    `items` in bound
      ? ([`item`, bound.items, formatItemValues, 0] as const)
      : ([`value`, bound.values, formatStringValues, 1] as const)
  return queryMissing({
    keys,
    saved: readSavedStatements(cacheName),
    keyOf: statement => statement[keyIndex],
    query: async batch => {
      console.log(`${cacheName}: asking about ${batch.length} ${variable}s`)
      const rows = await querySparql(`
      SELECT ?item ?value WHERE {
        VALUES ?${variable} { ${formatValues(batch)} }
        ?item wdt:${property} ?value .
        ${filter}
      }`)
      return rows.map(([item, value]): Statement => [item!, value!])
    },
    save: answers => appendSavedStatements(cacheName, answers),
  })
}

/** The items, such as `Q140`, as the values of a VALUES clause */
const formatItemValues = (items: readonly string[]): string =>
  items.map(item => `wd:${item}`).join(` `)

/** The strings as the values of a VALUES clause */
const formatStringValues = (values: readonly string[]): string =>
  values.map(value => `"${value}"`).join(` `)

/** A Wikidata item, such as `Q140`, and an OTT it has or a Link gives it */
export type ItemOtt = { item: string; ott: number }

/** A Wikidata item's English common name, with the OTT it was fetched for */
export type WikidataCommonName = { item: string; ott: number; name: string }

/** A row of Wikidata's details of a taxon, one item's for one OTT */
export type WikidataTaxon = {
  item: string
  ott: number
  label: string
  taxonName: string
  /** The rank's English label */
  rank: string
  /** The English Wikipedia article's title */
  article: string
  /** The Wikimedia Commons file name of a photo */
  photo: string
}

/**
 * Wikidata classes of articles about organisms: a taxon, a fossil taxon, a
 * clade, and a group known by a common name. An article in none, such as
 * candy for "Mints", is about something else
 */
const ORGANISM_CLASSES = [`Q16521`, `Q23038290`, `Q713623`, `Q55983715`]

/** The English labels of ranks, by item, or an empty string for one without */
const rankLabels = new Map<string, string>()
