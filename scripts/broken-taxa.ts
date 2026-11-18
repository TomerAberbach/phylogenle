import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

// A taxon the Open Tree synthesis found non-monophyletic, such as one whose
// members some source trees place apart. The dated tree has no node of its
// own for it, so it stands at the split where its members meet, which also
// holds its intruders: taxa outside it
export type BrokenTaxon = {
  ott: number
  // The synthesis's label for the split, such as `mrcaott42ott240665`
  split: string
  intruders: number
}

// Reads the synthesis's broken_taxa.json, which is too large to parse whole,
// one line at a time. It relies on the file's layout of one value per line,
// with each taxon at an indent of 2 spaces and its fields at 3
export const readBrokenTaxa = async (path: string): Promise<BrokenTaxon[]> => {
  const taxa: BrokenTaxon[] = []
  let current: BrokenTaxon | undefined
  let isInIntruders = false
  for await (const line of createInterface({ input: createReadStream(path) })) {
    const taxon = /^ {2}"ott(?<ott>\d+)": \{$/u.exec(line)
    if (taxon) {
      current = { ott: Number(taxon.groups!.ott), split: ``, intruders: 0 }
      taxa.push(current)
      continue
    }
    if (!current) {
      continue
    }
    const split = /^ {3}"mrca": "(?<split>[^"]+)"/u.exec(line)
    if (split) {
      current.split = split.groups!.split!
    } else if (line.startsWith(`   "intruding_taxa": [`)) {
      isInIntruders = !line.endsWith(`]`) && !line.endsWith(`],`)
    } else if (isInIntruders) {
      if (line.startsWith(`   ]`)) {
        isInIntruders = false
      } else {
        current.intruders++
      }
    }
  }
  return taxa.filter(({ split }) => split !== ``)
}
