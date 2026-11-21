import { expect, test } from 'vitest'
import { writeThumbnailUrl } from './commons.server.ts'

test(`a file's thumbnail is under the MD5 hash of its name`, () => {
  expect(writeThumbnailUrl(`Female Dolphin Fish.jpg`)).toBe(
    `https://upload.wikimedia.org/wikipedia/commons/thumb/9/98/Female_Dolphin_Fish.jpg/250px-Female_Dolphin_Fish.jpg`,
  )
})

test.each([
  { file: `Owl.svg`, name: `250px-Owl.svg.png` },
  { file: `Owl.tif`, name: `lossy-page1-250px-Owl.tif.jpg` },
  { file: `Owl.pdf`, name: `page1-250px-Owl.pdf.jpg` },
])(`the thumbnail of $file is $name`, ({ file, name }) => {
  expect(writeThumbnailUrl(file).endsWith(`/${name}`)).toBe(true)
})
