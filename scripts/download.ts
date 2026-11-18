// Downloads the pipeline's sources into data/raw/, skipping any already there
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'

const RAW_DIRECTORY = join(import.meta.dirname, `..`, `data`, `raw`)

const SOURCES = [
  {
    // OneZoom's fully dated tree of life, built from Open Tree synthesis 16.1.
    // CC BY 4.0: https://doi.org/10.5281/zenodo.19049120
    file: `dated-tree.tre`,
    url: `https://zenodo.org/records/19049120/files/equal_splits_median_tree.tre?download=1`,
  },
]

await mkdir(RAW_DIRECTORY, { recursive: true })
for (const { file, url } of SOURCES) {
  const path = join(RAW_DIRECTORY, file)
  if (existsSync(path)) {
    console.log(`${path} exists`)
    continue
  }
  console.log(`Downloading ${url}`)
  // Zenodo refuses fetch's default user agent
  const response = await fetch(url, {
    headers: { 'user-agent': `phylogenle-data-pipeline` },
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`${url} responded with ${response.status}`)
  }
  // Written to a partial file first, so an interrupted download isn't skipped
  // next time
  const partialPath = `${path}.partial`
  try {
    await pipeline(
      // The DOM and Node type the same stream differently
      Readable.fromWeb(response.body as ReadableStream),
      createWriteStream(partialPath),
    )
  } catch (error) {
    await rm(partialPath, { force: true })
    throw error
  }
  await rename(partialPath, path)
  console.log(`Saved ${path}`)
}
