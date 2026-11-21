import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

/**
 * Reads the OTTs of the Open Tree synthesis's Broken taxa from its
 * broken_taxa.json one line at a time, since the file is too large to parse
 * whole. It relies on the file's layout: one value per line, each taxon at an
 * indent of 2 spaces, and its fields, including the split its members meet at,
 * at 3
 */
export const readBrokenTaxa = async (path: string): Promise<number[]> => {
  const otts: number[] = []
  let current = 0
  for await (const line of createInterface({ input: createReadStream(path) })) {
    const taxon = /^ {2}"ott(?<ott>\d+)": \{$/u.exec(line)
    if (taxon) {
      current = Number(taxon.groups!.ott)
    } else if (current && line.startsWith(`   "mrca": `)) {
      otts.push(current)
      current = 0
    }
  }
  return otts
}
