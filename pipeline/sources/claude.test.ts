import { expect, test, vi } from 'vitest'
import { askInBatches } from './claude.ts'

test(`each batch's reply reaches onBatch with its batch, after a failed ask is asked again`, async () => {
  vi.spyOn(console, `log`).mockImplementation(() => {})
  vi.spyOn(console, `warn`).mockImplementation(() => {})
  let failures = 1
  const ask = (batch: number[]) => {
    if (failures > 0) {
      failures--
      return Promise.reject(new Error(`Missed an item`))
    }
    return Promise.resolve(batch.map(item => item * 10))
  }
  const replies: [number[], number[]][] = []

  await askInBatches({
    items: [1, 2, 3],
    batchSize: 2,
    ask,
    onBatch: (reply, batch) => replies.push([batch, reply]),
  })

  expect(
    replies.toSorted(([first], [second]) => first[0]! - second[0]!),
  ).toStrictEqual([
    [
      [1, 2],
      [10, 20],
    ],
    [[3], [30]],
  ])
})
