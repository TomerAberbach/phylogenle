import { expect, test, vi } from 'vitest'
import { queryMissing } from './query-missing.ts'
import type { Statement } from './query-missing.ts'

test(`only keys not asked about before are queried, and their answers are saved`, async () => {
  const query = vi.fn((): Promise<Statement[]> =>
    Promise.resolve([[`Q3`, `3`]]),
  )
  const save = vi.fn()

  const statements = await queryMissing({
    label: `Items`,
    keys: [`1`, `2`, `3`, `4`, `3`],
    saved: new Map<string, Statement[]>([
      [`1`, [[`Q1`, `1`]]],
      // Asked about before, with no statements
      [`2`, []],
    ]),
    keyOf: ([, value]) => value,
    query,
    save,
  })

  expect(statements).toStrictEqual([
    [`Q1`, `1`],
    [`Q3`, `3`],
  ])
  expect(query.mock.calls).toStrictEqual([[[`3`, `4`]]])
  expect(save.mock.calls).toStrictEqual([
    [
      new Map([
        [`3`, [[`Q3`, `3`]]],
        [`4`, []],
      ]),
    ],
  ])
})

test(`nothing is queried when every key was asked about before`, async () => {
  const query = vi.fn((): Promise<Statement[]> => Promise.resolve([]))

  await queryMissing({
    label: `Items`,
    keys: [`1`],
    saved: new Map([[`1`, []]]),
    keyOf: ([item]) => item,
    query,
    save: () => {},
  })

  expect(query).not.toHaveBeenCalled()
})
