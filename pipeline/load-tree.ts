import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import {
  readJson,
  readSuggestedNames,
  readTreePatches,
  writeJson,
} from './files/data-files.ts'
import {
  BROKEN_TAXA_PATH,
  BROKEN_TAXA_PLACEMENTS_PATH,
  DATED_TREE_PATH,
  SYNTHESIS_TREE_PATH,
  TAXONOMY_PATH,
} from './files/paths.ts'
import { nameSuggestedClades } from './names/gaps.ts'
import { readBrokenTaxa } from './tree/broken-taxa.ts'
import type { DatedTree } from './tree/dated-tree.ts'
import { parseDatedTree } from './tree/newick.ts'
import { placeBrokenTaxa } from './tree/place-taxa.ts'
import type { Placement } from './tree/place-taxa.ts'
import { nameSynthesisClades } from './tree/synthesis-clades.ts'
import { attachTaxonomyPlacedTips } from './tree/taxonomy-placed-tips.ts'
import { forEachTaxon } from './tree/taxonomy.ts'
import { patchTree } from './tree/tree-patches.ts'

/**
 * The Dated tree with the patches in data/tree-patches.json applied, the
 * synthesis clades whose labels it lost named again, each Broken taxon at its
 * placement, the clades of Suggested names the taxonomy lacks, and each tip
 * the synthesis places only by the taxonomy moved up to its nearest named
 * ancestor
 */
export const loadDatedTree = async (): Promise<DatedTree> => {
  const patches = readTreePatches()
  const tree = patchTree(readTree(DATED_TREE_PATH), patches)
  const synthesis = readTree(SYNTHESIS_TREE_PATH)
  nameSynthesisClades(tree, synthesis)
  await nameBrokenTaxa(tree)
  nameSuggestedClades(tree, readSuggestedNames())
  // Last, so names placed by members keep the nodes the members meet at
  return attachTaxonomyPlacedTips(
    tree,
    synthesis,
    new Set(
      patches.flatMap(patch =>
        `add` in patch ? [patch.add.ott, patch.sister] : patch.with.ott,
      ),
    ),
  )
}

/** Parses the Newick file at the path */
const readTree = (path: string): DatedTree =>
  parseDatedTree(readFileSync(path, `utf8`))

/** Labels each Broken taxon's node with the taxon */
const nameBrokenTaxa = async (tree: DatedTree): Promise<void> => {
  for (const { ott, node, name } of await loadBrokenTaxonPlacements(tree)) {
    tree.otts[node] = ott
    tree.names[node] = name
  }
}

/**
 * Places the Broken taxa, saving the result, since placing them reads the
 * whole taxonomy. Places them again when the tree differs from the one saved
 * with the result. Delete the file after `placeBrokenTaxa` changes
 */
const loadBrokenTaxonPlacements = async (
  tree: DatedTree,
): Promise<NamedPlacement[]> => {
  const treeId = fingerprint(tree)
  const saved = readJson<{ tree: string; placements: NamedPlacement[] }>(
    BROKEN_TAXA_PLACEMENTS_PATH,
    { tree: ``, placements: [] },
  )
  if (saved.tree === treeId) {
    return saved.placements
  }
  const placements = await placeBrokenTaxaByName(tree)
  writeJson(BROKEN_TAXA_PLACEMENTS_PATH, { tree: treeId, placements })
  return placements
}

/** Identifies the tree's shape and labels, which placements depend on */
const fingerprint = (tree: DatedTree): string =>
  createHash(`sha256`)
    .update(tree.parents)
    .update(tree.otts)
    .digest(`hex`)
    .slice(0, 16)

/** Places the Broken taxa, each with its name in the taxonomy */
const placeBrokenTaxaByName = async (
  tree: DatedTree,
): Promise<NamedPlacement[]> => {
  const broken = new Set(await readBrokenTaxa(BROKEN_TAXA_PATH))
  // Indexed by OTT. Starts above the largest OTT in the taxonomy and doubles
  // when a larger one appears
  let taxonParents = new Int32Array(1 << 23)
  const names = new Map<number, string>()
  await forEachTaxon(TAXONOMY_PATH, ({ ott, parent, name }) => {
    if (ott >= taxonParents.length) {
      const grown = new Int32Array(Math.max(ott + 1, 2 * taxonParents.length))
      grown.set(taxonParents)
      taxonParents = grown
    }
    taxonParents[ott] = parent
    if (broken.has(ott)) {
      names.set(ott, name)
    }
  })
  return placeBrokenTaxa(tree, taxonParents, broken).map(placement => ({
    ...placement,
    name: names.get(placement.ott)!,
  }))
}

type NamedPlacement = Placement & { name: string }
