import { writeFileSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { readBrokenTaxa } from './broken-taxa.ts'

test(`each broken taxon reads as its split and how many taxa intrude`, async () => {
  const path = join(await mkdtemp(join(tmpdir(), `broken-taxa-`)), `b.json`)
  writeFileSync(
    path,
    `{
 "non_monophyletic_taxa": {
  "ott1000109": {
   "attachment_points": {
    "mrcaott127113ott323574": [
     "mrcaott323574ott323584"
    ]
   },
   "intruding_taxa": [
    "ott127115",
    "ott127116"
   ],
   "mrca": "mrcaott127113ott323576"
  },
  "ott1000160": {
   "intruding_taxa": [],
   "mrca": "mrcaott14798ott46749"
  }
 }
}
`,
  )

  const taxa = await readBrokenTaxa(path)

  expect(taxa).toStrictEqual([
    { ott: 1_000_109, split: `mrcaott127113ott323576`, intruders: 2 },
    { ott: 1_000_160, split: `mrcaott14798ott46749`, intruders: 0 },
  ])
})
