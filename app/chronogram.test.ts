import { expect, test } from 'vitest'
import { parseDatedTree } from '../scripts/dated-tree.ts'
import { buildChronogram } from './chronogram.ts'
import { computeDepths } from './game-tree.ts'
import type { GameTree } from './game-tree.ts'

const parseGameTree = (newick: string): GameTree => {
  const tree = parseDatedTree(newick)
  return {
    parents: [...tree.parents],
    ages: [...tree.ages],
    otts: [...tree.otts],
    names: tree.names,
  }
}

const TREE = parseGameTree(
  `(((Owls_ott1:62,Eagles_ott2:62)Afroaves_ott3:2,Parrots_ott4:64)Telluraves_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
)
const DEPTHS = computeDepths(TREE)
const node = (name: string): number => TREE.names.indexOf(name)

// Every test's Answer is owls
const build = (guesses: string[]) =>
  buildChronogram({
    tree: TREE,
    depths: DEPTHS,
    guessNodes: guesses.map(node),
    answerNode: node(`Owls`),
  })

test(`guesses join the answer's lineage at the splits between them`, () => {
  const chronogram = build([`Parrots`, `Eagles`])

  expect(chronogram).toStrictEqual([
    { kind: `split`, parent: -1, age: 64 },
    { kind: `guess`, parent: 0, guess: 0 },
    { kind: `split`, parent: 0, age: 62 },
    { kind: `guess`, parent: 2, guess: 1 },
    { kind: `answer`, parent: 2 },
  ])
})

test(`splits that no two members meet at are left out`, () => {
  const chronogram = build([`Crocodiles`])

  expect(chronogram).toStrictEqual([
    { kind: `split`, parent: -1, age: 250 },
    { kind: `guess`, parent: 0, guess: 0 },
    { kind: `answer`, parent: 0 },
  ])
})

test(`a guess that contains the answer becomes a leaf at its own split`, () => {
  const chronogram = build([`Archosaurs`])

  expect(chronogram).toStrictEqual([
    { kind: `split`, parent: -1, age: 250 },
    { kind: `guess`, parent: 0, guess: 0 },
    { kind: `answer`, parent: 0 },
  ])
})

test(`a guess of the answer takes the answer's leaf`, () => {
  const chronogram = build([`Eagles`, `Owls`])

  expect(chronogram).toStrictEqual([
    { kind: `split`, parent: -1, age: 62 },
    { kind: `guess`, parent: 0, guess: 0 },
    { kind: `guess`, parent: 0, guess: 1 },
  ])
})

test(`before any guess, the chronogram is the answer alone`, () => {
  const chronogram = build([])

  expect(chronogram).toStrictEqual([{ kind: `answer`, parent: -1 }])
})
