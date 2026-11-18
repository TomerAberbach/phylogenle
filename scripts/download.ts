// Downloads the pipeline's sources into data/raw/, skipping any already there
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'
import {
  BROKEN_TAXA_PATH,
  DATED_TREE_PATH,
  RAW_DIRECTORY,
  SYNTHESIS_TREE_PATH,
} from './paths.ts'

const SOURCES = [
  {
    // OneZoom's fully dated tree of life, built from Open Tree synthesis 16.1.
    // CC BY 4.0: https://doi.org/10.5281/zenodo.19049120
    path: DATED_TREE_PATH,
    url: `https://zenodo.org/records/19049120/files/equal_splits_median_tree.tre?download=1`,
  },
  {
    // The Open Tree synthesis's taxa that aren't monophyletic, with the split
    // each one's members meet at. CC0
    path: BROKEN_TAXA_PATH,
    url: `https://files.opentreeoflife.org/synthesis/opentree16.1/output/labelled_supertree/broken_taxa.json`,
  },
  {
    // The Open Tree synthesis itself, whose clade labels the dated tree
    // partly lost. CC0
    path: SYNTHESIS_TREE_PATH,
    url: `https://files.opentreeoflife.org/synthesis/opentree16.1/output/labelled_supertree/labelled_supertree_ottnames.tre`,
  },
]

await mkdir(RAW_DIRECTORY, { recursive: true })
for (const { path, url } of SOURCES) {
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
