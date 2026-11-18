import { existsSync, readFileSync } from 'node:fs'
import { readBrokenTaxa } from './broken-taxa.ts'
import type { BrokenTaxon } from './broken-taxa.ts'
import { parseDatedTree } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'
import {
  BROKEN_TAXA_PATH,
  BROKEN_TAXA_SUMMARY_PATH,
  DATED_TREE_PATH,
  SYNTHESIS_TREE_PATH,
} from './paths.ts'
import { nameSynthesisClades } from './synthesis-clades.ts'
import { readTsv, writeTsv } from './tsv.ts'

// The synthesis's broken taxa, summarized once into a small file, since the
// full file takes a while to read
export const loadBrokenTaxa = async (): Promise<BrokenTaxon[]> => {
  if (!existsSync(BROKEN_TAXA_SUMMARY_PATH)) {
    const taxa = await readBrokenTaxa(BROKEN_TAXA_PATH)
    writeTsv(
      BROKEN_TAXA_SUMMARY_PATH,
      [`ott`, `split`, `intruders`],
      taxa.map(({ ott, split, intruders }) => [
        String(ott),
        split,
        String(intruders),
      ]),
    )
  }
  return readTsv(BROKEN_TAXA_SUMMARY_PATH).map(([ott, split, intruders]) => ({
    ott: Number(ott),
    split: split!,
    intruders: Number(intruders),
  }))
}

// The dated tree, with each broken taxon at its split, and the synthesis
// clades whose labels it lost named again, along with how many intruders each
// of those holds. Where broken taxa share a split, the one with the fewest
// intruders takes it
export const loadDatedTree = async (): Promise<{
  tree: DatedTree
  intruders: Map<number, number>
}> => {
  const splitOtts = new Map<string, number>()
  const chosen = new Map<string, BrokenTaxon>()
  for (const taxon of await loadBrokenTaxa()) {
    const current = chosen.get(taxon.split)
    if (!current || taxon.intruders < current.intruders) {
      chosen.set(taxon.split, taxon)
      splitOtts.set(taxon.split, taxon.ott)
    }
  }
  const tree = parseDatedTree(readFileSync(DATED_TREE_PATH, `utf8`), splitOtts)
  const intruders = nameSynthesisClades(
    tree,
    parseDatedTree(readFileSync(SYNTHESIS_TREE_PATH, `utf8`)),
  )
  for (const { ott, intruders: count } of chosen.values()) {
    intruders.set(ott, count)
  }
  return { tree, intruders }
}
