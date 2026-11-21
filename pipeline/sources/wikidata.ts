import { chunk } from './chunk.ts'
import { MAX_VALUES_PER_QUERY, querySparql } from './sparql.ts'

/**
 * Every English common name of an item with an Open Tree Taxonomy ID, as rows
 * of the item, the OTT, and the name
 */
export const fetchAllCommonNames = (): Promise<string[][]> =>
  querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ?item wdt:P9157 ?ott ;
        wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`)

/**
 * The English common names of items linked to OTTs, at most
 * `MAX_VALUES_PER_QUERY` of them, as rows of the item, the linked OTT, and the
 * name
 */
export const fetchLinkedCommonNames = (
  links: readonly (readonly string[])[],
): Promise<string[][]> =>
  querySparql(`
    SELECT ?item ?ott ?name WHERE {
      ${bindLinks(links)}
      ?item wdt:P1843 ?name .
      FILTER(LANG(?name) = "en")
    }`)

/**
 * The details of the items with the OTTs, or of the items linked to OTTs, at
 * most `MAX_VALUES_PER_QUERY` of either: rows of the item, the OTT, the English
 * label, the scientific name, the rank's English label, the English Wikipedia
 * article, and the photo
 */
export const fetchTaxonDetails = async (
  bound:
    { otts: readonly string[] } | { links: readonly (readonly string[])[] },
): Promise<string[][]> => {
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
  return rows.map(([item, ott, label, taxonName, rank, article, image]) => [
    item!,
    ott!,
    label!,
    taxonName!,
    rankLabels.get(rank!) ?? ``,
    article!,
    image!,
  ])
}

/** The items with the OTTs, each with its OTT */
export const findItemsByOtt = (otts: string[]): Promise<Statement[]> =>
  queryStatements(`P9157`, { values: otts })

/**
 * The items with the OTTs that have an English Wikipedia article, each with
 * its OTT
 */
export const findItemsWithArticles = (otts: string[]): Promise<Statement[]> =>
  queryStatements(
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
    property,
    { values: ids },
    `FILTER NOT EXISTS { ?item wdt:P9157 [] }`,
  )

/** The scientific names of the items, each with its item */
export const fetchTaxonNames = (items: string[]): Promise<Statement[]> =>
  queryStatements(`P225`, { items })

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
 * How many Wikimedia sites have a page on each item, at most
 * `MAX_VALUES_PER_QUERY` of them, as rows of the item and the count
 */
export const fetchSitelinks = (items: readonly string[]): Promise<string[][]> =>
  querySparql(`
    SELECT ?item ?sitelinks WHERE {
      VALUES ?item { ${formatItemValues(items)} }
      ?item wikibase:sitelinks ?sitelinks .
    }`)

/** The items that are about organisms */
export const findOrganismItems = async (
  items: string[],
): Promise<Set<string>> => {
  const found = new Set<string>()
  for (const batch of chunk(items, MAX_VALUES_PER_QUERY)) {
    const rows = await querySparql(`
      SELECT DISTINCT ?item WHERE {
        VALUES ?item { ${formatItemValues(batch)} }
        VALUES ?class { ${formatItemValues(ORGANISM_CLASSES)} }
        ?item wdt:P31 ?class .
      }`)
    for (const [item] of rows) {
      found.add(item!)
    }
  }
  return found
}

/** A VALUES clause that binds the item with each OTT to it */
const bindOtts = (otts: readonly string[]): string => `
    VALUES ?ott { ${formatStringValues(otts)} }
    ?item wdt:P9157 ?ott .`

/** A VALUES clause that binds each item, such as `Q140`, to an OTT */
const bindLinks = (links: readonly (readonly string[])[]): string =>
  `VALUES (?item ?ott) { ${links
    .map(([item, ott]) => `(wd:${item} "${ott}")`)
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
 * Queries the statements of a property whose items or values are among the
 * given ones, in batches, and returns each item with its value
 */
const queryStatements = async (
  property: string,
  bound: { items: string[] } | { values: string[] },
  filter = ``,
): Promise<Statement[]> => {
  const [variable, values, formatValues] =
    `items` in bound
      ? [`item`, bound.items, formatItemValues]
      : [`value`, bound.values, formatStringValues]
  const statements: Statement[] = []
  for (const [index, batch] of chunk(values, MAX_VALUES_PER_QUERY).entries()) {
    const start = index * MAX_VALUES_PER_QUERY
    console.log(
      `${property} ${variable}s ${start + 1} to ${start + batch.length}`,
    )
    const rows = await querySparql(`
      SELECT ?item ?value WHERE {
        VALUES ?${variable} { ${formatValues(batch)} }
        ?item wdt:${property} ?value .
        ${filter}
      }`)
    statements.push(...rows.map(([item, value]): Statement => [item!, value!]))
  }
  return statements
}

/** The items, such as `Q140`, as the values of a VALUES clause */
const formatItemValues = (items: readonly string[]): string =>
  items.map(item => `wd:${item}`).join(` `)

/** The strings as the values of a VALUES clause */
const formatStringValues = (values: readonly string[]): string =>
  values.map(value => `"${value}"`).join(` `)

/** A Wikidata item, such as `Q140`, and a value of one of its statements */
type Statement = [item: string, value: string]

/**
 * Wikidata classes of articles about organisms: a taxon, a fossil taxon, a
 * clade, and a group known by a common name. An article in none, such as
 * candy for "Mints", is about something else
 */
const ORGANISM_CLASSES = [`Q16521`, `Q23038290`, `Q713623`, `Q55983715`]

/** The English labels of ranks, by item, or an empty string for one without */
const rankLabels = new Map<string, string>()
