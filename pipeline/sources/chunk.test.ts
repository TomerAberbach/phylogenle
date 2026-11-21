import { expect, test } from 'vitest'
import { chunk } from './chunk.ts'

test.each([
  {
    values: [1, 2, 3, 4],
    chunks: [
      [1, 2],
      [3, 4],
    ],
  },
  { values: [1, 2, 3, 4, 5], chunks: [[1, 2], [3, 4], [5]] },
  { values: [], chunks: [] },
])(`$values splits into runs of 2 as $chunks`, ({ values, chunks }) => {
  expect(chunk(values, 2)).toStrictEqual(chunks)
})
