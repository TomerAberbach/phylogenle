import { expect, test } from 'vitest'
import { parseGameTree } from '../test/game-tree.ts'
import { buildChronogram } from './chronogram.ts'

const TREE = parseGameTree(
  `(((Owls_ott1:62,Eagles_ott2:62)Afroaves_ott3:2,Parrots_ott4:64)Telluraves_ott5:186,Crocodiles_ott6:250)Archosaurs_ott7;`,
)
const node = (name: string): number => TREE.names.indexOf(name)

const build = (misses: string[], answer = `Owls`) =>
  buildChronogram({
    tree: TREE,
    missNodes: misses.map(node),
    answerNode: node(answer),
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

test(`splits that no two leaves meet at are left out`, () => {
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

test(`the node order is the same whichever answer the guesses surround`, () => {
  const deepAnswer = build([`Crocodiles`], `Owls`)
  const shallowAnswer = build([`Owls`], `Crocodiles`)

  expect(deepAnswer.map(({ kind }) => kind)).toStrictEqual(
    shallowAnswer.map(({ kind }) => kind),
  )
})

test(`before any guess, the chronogram is the answer alone`, () => {
  const chronogram = build([])

  expect(chronogram).toStrictEqual([{ kind: `answer`, parent: -1 }])
})
