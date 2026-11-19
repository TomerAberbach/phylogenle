import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { readBrokenTaxa } from './broken-taxa.ts'
import { readSuggestedNames, readTreePatches } from './data-files.ts'
import { parseDatedTree } from './dated-tree.ts'
import type { DatedTree } from './dated-tree.ts'
import { nameSuggestedClades } from './gaps.ts'
import {
  BROKEN_TAXA_PATH,
  BROKEN_TAXA_PLACEMENTS_PATH,
  DATED_TREE_PATH,
  SYNTHESIS_TREE_PATH,
  TAXONOMY_PATH,
} from './paths.ts'
import { placeBrokenTaxa } from './place-taxa.ts'
import { nameSynthesisClades } from './synthesis-clades.ts'
import { forEachTaxon } from './taxonomy.ts'
import { patchTree } from './tree-patches.ts'
import { readTsv, writeTsv } from './tsv.ts'

type NamedPlacement = {
  ott: number
  node: number
  name: string
  intruders: number
}

// Identifies the tree's shape and labels, which placements depend on
const fingerprint = (tree: DatedTree): string =>
  createHash(`sha256`)
    .update(tree.parents)
    .update(tree.otts)
    .digest(`hex`)
    .slice(0, 16)

// Places the Broken taxa, saving the result, since placing them reads the
// whole taxonomy. Places them again when the tree differs from the one saved
// with the result. Delete the file after the placement changes
const loadBrokenTaxonPlacements = async (
  tree: DatedTree,
): Promise<NamedPlacement[]> => {
  const treeId = fingerprint(tree)
  const saved = existsSync(BROKEN_TAXA_PLACEMENTS_PATH)
    ? readTsv(BROKEN_TAXA_PLACEMENTS_PATH)
    : []
  const rows =
    saved.length > 0 && saved.every(([tree]) => tree === treeId)
      ? saved
      : await placeAndSave(tree, treeId)
  return rows.map(([, ott, node, name, intruders]) => ({
    ott: Number(ott),
    node: Number(node),
    name: name!,
    intruders: Number(intruders),
  }))
}

const placeAndSave = async (
  tree: DatedTree,
  treeId: string,
): Promise<string[][]> => {
  const broken = new Set(await readBrokenTaxa(BROKEN_TAXA_PATH))
  const taxonParents = new Int32Array(1 << 23)
  const names = new Map<number, string>()
  await forEachTaxon(TAXONOMY_PATH, ({ ott, parent, name }) => {
    taxonParents[ott] = parent
    if (broken.has(ott)) {
      names.set(ott, name)
    }
  })
  const rows = placeBrokenTaxa(tree, taxonParents, broken).map(
    ({ ott, node, intruders }) => [
      treeId,
      String(ott),
      String(node),
      names.get(ott)!,
      String(intruders),
    ],
  )
  writeTsv(
    BROKEN_TAXA_PLACEMENTS_PATH,
    [`tree`, `ott`, `node`, `name`, `intruders`],
    rows,
  )
  return rows
}

// The dated tree, with the patches in data/tree-patches.json, the synthesis
// clades whose labels it lost named again, each Broken taxon at its placement, and the clades of suggested names that
// the taxonomy lacks, along with how many Intruders each lost clade and Broken
// taxon holds
export const loadDatedTree = async (): Promise<{
  tree: DatedTree
  intruders: Map<number, number>
}> => {
  const tree = patchTree(
    parseDatedTree(readFileSync(DATED_TREE_PATH, `utf8`)),
    readTreePatches(),
  )
  const intruders = nameSynthesisClades(
    tree,
    parseDatedTree(readFileSync(SYNTHESIS_TREE_PATH, `utf8`)),
  )
  for (const {
    ott,
    node,
    name,
    intruders: count,
  } of await loadBrokenTaxonPlacements(tree)) {
    tree.otts[node] = ott
    tree.names[node] = name
    intruders.set(ott, count)
  }
  nameSuggestedClades(tree, readSuggestedNames())
  return { tree, intruders }
}
