import type { GameTree } from '../app/game-tree.ts'
import { parseDatedTree } from '../scripts/dated-tree.ts'

// A Game tree from Newick, for tests to write trees readably
export const parseGameTree = (newick: string): GameTree => {
  const tree = parseDatedTree(newick)
  return {
    parents: [...tree.parents],
    ages: [...tree.ages],
    otts: [...tree.otts],
    names: tree.names,
  }
}
