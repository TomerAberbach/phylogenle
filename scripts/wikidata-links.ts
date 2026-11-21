/**
 * Wikidata's property for each taxonomy that Open Tree Taxonomy rows cite as
 * a source
 */
export const SOURCE_PROPERTIES = {
  ncbi: `P685`,
  gbif: `P846`,
  worms: `P850`,
  irmng: `P5055`,
  if: `P1391`,
} as const

/**
 * Reads a taxon's sourceinfo, such as `ncbi:8570,worms:196112`, as its IDs in
 * the taxonomies Wikidata also records, such as `ncbi:8570`
 */
export const parseSourceIds = (sourceinfo: string): string[] =>
  sourceinfo
    .split(`,`)
    .filter(sourceId =>
      Object.hasOwn(SOURCE_PROPERTIES, sourceId.split(`:`)[0]!),
    )

export type Link = { item: string; ott: number }

/**
 * Links each item to the OTT its matches agree on, leaving out an item whose
 * matches point to different OTTs
 */
export const resolveLinks = (matches: Iterable<Link>): Map<string, number> => {
  const otts = new Map<string, Set<number>>()
  for (const { item, ott } of matches) {
    otts.set(item, (otts.get(item) ?? new Set()).add(ott))
  }
  return new Map(
    otts
      .entries()
      .filter(([, itemOtts]) => itemOtts.size === 1)
      .map(([item, itemOtts]) => [item, itemOtts.values().next().value!]),
  )
}

/**
 * Leaves out a match whose item's scientific names are all other than the
 * taxon's name and synonyms, as when another taxonomy reused an ID or two
 * kingdoms share a name. An item without a scientific name stays matched.
 * Both maps hold lowercased names
 */
export const keepMatchesWithTaxonNames = (
  matches: Link[],
  itemNames: ReadonlyMap<string, string[]>,
  taxonNames: ReadonlyMap<number, ReadonlySet<string>>,
): Link[] =>
  matches.filter(({ item, ott }) => {
    const names = itemNames.get(item) ?? []
    return (
      names.length === 0 ||
      names.some(name => taxonNames.get(ott)?.has(name) ?? false)
    )
  })
