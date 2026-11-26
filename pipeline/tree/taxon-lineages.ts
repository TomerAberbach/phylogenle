import { forEachTaxon } from './taxonomy.ts'

/** The taxonomy's groups each taxon is in, from its own parent up, by OTT */
export const readTaxonLineages = async (
  path: string,
  otts: readonly number[],
): Promise<Map<number, number[]>> => {
  const parents = new Map<number, number>()
  await forEachTaxon(path, ({ ott, parent }) => {
    parents.set(ott, parent)
  })
  return new Map(
    otts.map(ott => {
      const lineage: number[] = []
      for (let group = parents.get(ott); group; group = parents.get(group)) {
        lineage.push(group)
      }
      return [ott, lineage]
    }),
  )
}
