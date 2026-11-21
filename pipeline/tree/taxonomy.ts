import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

/** A row of the Open Tree Taxonomy's taxonomy.tsv */
export type Taxon = {
  ott: number
  /** 0 for the root */
  parent: number
  name: string
  /**
   * The taxon's IDs in the taxonomies it was built from, such as
   * `ncbi:8570,worms:196112`
   */
  sourceinfo: string
}

/** Reads taxonomy.tsv, which lists each parent before its children */
export const forEachTaxon = (
  path: string,
  visit: (taxon: Taxon) => void,
): Promise<void> =>
  forEachRow(path, ([ott, parent, name, , sourceinfo]) => {
    visit({
      ott: Number(ott),
      parent: Number(parent),
      name: name!,
      sourceinfo: sourceinfo!,
    })
  })

/** The synonyms of the taxa with the OTTs, by OTT */
export const readSynonyms = async (
  path: string,
  otts: ReadonlySet<number>,
): Promise<Map<number, string[]>> => {
  const synonyms = new Map<number, string[]>()
  await forEachSynonym(path, ({ name, ott }) => {
    if (otts.has(ott)) {
      const names = synonyms.get(ott) ?? []
      names.push(name)
      synonyms.set(ott, names)
    }
  })
  return synonyms
}

/** Reads synonyms.tsv: each other name of a taxon */
export const forEachSynonym = (
  path: string,
  visit: (synonym: { name: string; ott: number }) => void,
): Promise<void> =>
  forEachRow(path, ([name, ott]) => {
    visit({ name: name!, ott: Number(ott) })
  })

/**
 * Reads a file of the taxonomy one row at a time below its header, since the
 * files are too large to read whole. Their columns are separated by `\t|\t`
 */
const forEachRow = async (
  path: string,
  visit: (columns: string[]) => void,
): Promise<void> => {
  let isHeader = true
  for await (const line of createInterface({ input: createReadStream(path) })) {
    if (!isHeader) {
      visit(line.split(`\t|\t`))
    }
    isHeader = false
  }
}
