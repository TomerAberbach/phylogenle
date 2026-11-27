import { expect, test, vi } from 'vitest'
import { parseGameTree } from '../test/game-tree.ts'
import {
  askForExplanations,
  listBestKnownMembers,
  listUnexplained,
} from './explanations.ts'
import type { Explanation } from './explanations.ts'

const OWLS = {
  ott: 1,
  name: `Owls`,
  isSpecies: false,
  members: [{ ott: 2, name: `Barn owl` }],
  intro: ``,
}

const EXPLANATION: Explanation = {
  sentence: `Birds that hunt at night.`,
  shortText: `night hunters`,
  photoMembers: [2],
}

const ask = (fields: Partial<Explanation>) =>
  askForExplanations([OWLS], () =>
    Promise.resolve({ clades: [{ ott: 1, ...EXPLANATION, ...fields }] }),
  )

test(`a fitting explanation is kept`, async () => {
  const written = await ask({})

  expect(written).toStrictEqual(new Map([[1, EXPLANATION]]))
})

test.each([
  [`a long sentence`, { sentence: `a`.repeat(111) }],
  [`a blank sentence`, { sentence: ` ` }],
  [`short text that repeats its name`, { shortText: `an owl of the night` }],
  [`long short text`, { shortText: `a`.repeat(35) }],
  [`a member that wasn't offered`, { photoMembers: [3] }],
])(`an explanation with %s is left out`, async (_problem, fields) => {
  vi.spyOn(console, `warn`).mockImplementation(() => {})

  const written = await ask(fields)

  expect(written.size).toBe(0)
})

const TREE = parseGameTree(
  `((Owls_ott1:60,Eagles_ott2:60)Birds_ott3:40)Root_ott4;`,
)

test(`a clade's members are those inside it, best known first`, () => {
  const members = listBestKnownMembers(TREE, [3, 2, 1])

  expect(
    members.map(nodes => nodes.map(node => TREE.otts[node])),
  ).toStrictEqual([[3, 2, 1], [2, 1], [], []])
})

test(`clades without an explanation, or renamed since, are unexplained`, () => {
  const nodes = listUnexplained(
    TREE,
    new Map([
      [1, { name: `Owls` }],
      [2, { name: `Raptors` }],
      [3, { name: `Birds` }],
    ]),
  )

  expect(nodes.map(node => TREE.otts[node])).toStrictEqual([4, 2])
})
