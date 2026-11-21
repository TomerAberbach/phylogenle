// Downloads the pipeline's sources into data/raw/, skipping any already there
import { execFile } from 'node:child_process'
import { createWriteStream, existsSync } from 'node:fs'
import { mkdir, rename, rm } from 'node:fs/promises'
import { basename } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream } from 'node:stream/web'
import { promisify } from 'node:util'
import {
  BROKEN_TAXA_PATH,
  DATED_TREE_PATH,
  RAW_DIRECTORY,
  SYNONYMS_PATH,
  SYNTHESIS_TREE_PATH,
  TAXONOMY_ARCHIVE_PATH,
  TAXONOMY_PATH,
} from '../pipeline/files/paths.ts'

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
    // The Open Tree synthesis itself, whose clade labels the Dated tree
    // partly lost. CC0
    path: SYNTHESIS_TREE_PATH,
    url: `https://files.opentreeoflife.org/synthesis/opentree16.1/output/labelled_supertree/labelled_supertree_ottnames.tre`,
  },
  {
    // The Open Tree Taxonomy the synthesis used, with each taxon's members and
    // its IDs in other taxonomies. CC0
    path: TAXONOMY_ARCHIVE_PATH,
    url: `https://files.opentreeoflife.org/ott/ott3.7.3/ott3.7.3.tgz`,
  },
]

const runFile = promisify(execFile)

/**
 * Writes to a partial file first, so an interrupted download isn't skipped
 * next time
 */
const downloadFile = async (url: string, path: string): Promise<void> => {
  // Zenodo refuses fetch's default user agent
  const response = await fetch(url, {
    headers: { 'user-agent': `phylogenle-data-pipeline` },
  })
  if (!response.ok || !response.body) {
    await response.body?.cancel()
    throw new Error(`${url} responded with ${response.status}`)
  }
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
}

/** Extracts the file of the same name from the taxonomy archive */
const extractFromTaxonomy = async (path: string): Promise<void> => {
  await runFile(`tar`, [
    `-xzf`,
    TAXONOMY_ARCHIVE_PATH,
    `-C`,
    RAW_DIRECTORY,
    `--strip-components=1`,
    `ott3.7.3/${basename(path)}`,
  ])
}

await mkdir(RAW_DIRECTORY, { recursive: true })
for (const { path, url } of SOURCES) {
  if (existsSync(path)) {
    console.log(`${path} exists`)
    continue
  }
  console.log(`Downloading ${url}`)
  await downloadFile(url, path)
  console.log(`Saved ${path}`)
}

for (const path of [TAXONOMY_PATH, SYNONYMS_PATH]) {
  if (!existsSync(path)) {
    console.log(`Extracting ${path}`)
    await extractFromTaxonomy(path)
  }
}
