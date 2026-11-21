import { expect, test } from 'vitest'
import { writeThumbnailUrl } from './commons.ts'

test(`a file's thumbnail is under the MD5 hash of its name`, () => {
  expect(writeThumbnailUrl(`Female Dolphin Fish.jpg`)).toBe(
    `https://upload.wikimedia.org/wikipedia/commons/thumb/9/98/Female_Dolphin_Fish.jpg/250px-Female_Dolphin_Fish.jpg`,
  )
})
