import type { GameTree } from '../app/tree.ts'
import { parseDatedTree } from '../scripts/dated-tree.ts'

export const parseGameTree = (newick: string): GameTree => {
  const tree = parseDatedTree(newick)
  return {
    parents: [...tree.parents],
    ages: [...tree.ages],
    otts: [...tree.otts],
    names: tree.names,
  }
}
