// Asks Claude, through `claude -p` on the user's subscription, for a Verdict
// on each of the best-known Candidates, and saves them to data/verdicts.json.
// Saves after every batch, so a rerun reviews only the Candidates still
// missing. Pass a number to review that many Candidates
import { execFile } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import type { Candidate } from './candidates.ts'
import { CANDIDATES_PATH, VERDICTS_PATH } from './paths.ts'
import { reviewCandidates } from './verdicts.ts'
import type { Reviewer, Verdict } from './verdicts.ts'

const DEFAULT_REVIEW_COUNT = 10_000
const BATCH_SIZE = 50
const CONCURRENCY = 4
const ATTEMPTS = 3

const runFile = promisify(execFile)

const reviewWithClaude: Reviewer = async (prompt, schema) => {
  // Without an API key in the environment, Claude Code uses the subscription
  const { ANTHROPIC_API_KEY: _apiKey, ...env } = process.env
  const { stdout } = await runFile(
    `claude`,
    [
      `-p`,
      prompt,
      `--model`,
      `sonnet`,
      `--output-format`,
      `json`,
      `--json-schema`,
      JSON.stringify(schema),
      `--tools`,
      ``,
      `--system-prompt`,
      `You review taxonomy data and reply only through the given schema.`,
      `--setting-sources`,
      ``,
      `--no-session-persistence`,
      `--strict-mcp-config`,
    ],
    // Outside the repository, so no project instructions load
    { cwd: tmpdir(), env, maxBuffer: 64 * 1024 * 1024 },
  )
  const result = JSON.parse(stdout) as {
    is_error: boolean
    result: string
    structured_output?: unknown
  }
  if (result.is_error || result.structured_output === undefined) {
    throw new Error(`claude -p failed: ${result.result}`)
  }
  return result.structured_output
}

const reviewCount = Number(process.argv[2] ?? DEFAULT_REVIEW_COUNT)
const candidates = (
  JSON.parse(readFileSync(CANDIDATES_PATH, `utf8`)) as Candidate[]
).slice(0, reviewCount)
const verdicts = new Map<number, Verdict>(
  existsSync(VERDICTS_PATH)
    ? (JSON.parse(readFileSync(VERDICTS_PATH, `utf8`)) as Verdict[]).map(
        verdict => [verdict.ott, verdict],
      )
    : [],
)
const pending = candidates.filter(({ ott }) => !verdicts.has(ott))
const batches: Candidate[][] = []
for (let start = 0; start < pending.length; start += BATCH_SIZE) {
  batches.push(pending.slice(start, start + BATCH_SIZE))
}
console.log(
  `Reviewing ${pending.length} of ${candidates.length} candidates in ${batches.length} batches`,
)

const save = () => {
  const sorted = verdicts
    .values()
    .toArray()
    .sort((first, second) => first.ott - second.ott)
  writeFileSync(VERDICTS_PATH, `${JSON.stringify(sorted, null, 1)}\n`)
}

// Retries a batch whose reply fails or misses a Candidate
const reviewWithRetries = async (batch: Candidate[]): Promise<Verdict[]> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await reviewCandidates(batch, reviewWithClaude)
    } catch (error) {
      if (attempt === ATTEMPTS) {
        throw error
      }
      console.warn(`Retrying a batch after: ${String(error)}`)
    }
  }
}

let finished = 0
const work = async (): Promise<void> => {
  for (let batch = batches.shift(); batch; batch = batches.shift()) {
    for (const verdict of await reviewWithRetries(batch)) {
      verdicts.set(verdict.ott, verdict)
    }
    save()
    finished++
    console.log(`${finished} batches reviewed`)
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, work))
console.log(`Saved ${verdicts.size} verdicts`)
