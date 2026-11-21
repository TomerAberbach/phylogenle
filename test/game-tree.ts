import type { GameTree } from '../app/game/tree.ts'
import { parseDatedTree } from '../pipeline/tree/dated-tree.ts'

export const parseGameTree = (newick: string): GameTree => {
  const tree = parseDatedTree(newick)
  return {
    parents: [...tree.parents],
    ages: [...tree.ages],
    otts: [...tree.otts],
    names: tree.names,
  }
}
