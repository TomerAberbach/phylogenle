import { execFile } from 'node:child_process'
import { tmpdir } from 'node:os'
import { promisify } from 'node:util'
import { chunk } from './chunk.ts'

/**
 * Sends a prompt to Claude through `claude -p` on the user's subscription,
 * with no tools, and returns its reply, which matches the JSON schema
 */
export const askClaude: AskClaude = async (prompt, schema) => {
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

/**
 * Asks about the items in batches of `batchSize`, a few batches at a time, and
 * passes each batch's reply to `onBatch` as it arrives, so the caller can save
 * it. A batch whose `ask` throws, as on a reply that misses an item, is asked
 * again. Logs the progress
 */
export const askInBatches = async <T, R>({
  items,
  batchSize,
  ask,
  onBatch,
}: {
  items: T[]
  batchSize: number
  ask: (batch: T[]) => Promise<R>
  onBatch: (reply: R, batch: T[]) => void
}): Promise<void> => {
  const batches = chunk(items, batchSize)
  console.log(`Asking about ${items.length} in ${batches.length} batches`)
  let finished = 0
  await runConcurrently(batches, async batch => {
    onBatch(await withRetries(() => ask(batch)), batch)
    finished++
    console.log(`${finished} of ${batches.length} batches done`)
  })
}

/** Runs the task again when it throws, up to `ATTEMPTS` attempts in all */
const withRetries = async <T>(task: () => Promise<T>): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await task()
    } catch (error) {
      if (attempt === ATTEMPTS) {
        throw error
      }
      console.warn(`Retrying after: ${String(error)}`)
    }
  }
}

/** Runs `run` on every item, at most `CONCURRENCY` at a time */
const runConcurrently = async <T>(
  items: T[],
  run: (item: T) => Promise<void>,
): Promise<void> => {
  const queue = [...items]
  const work = async (): Promise<void> => {
    for (let item = queue.shift(); item !== undefined; item = queue.shift()) {
      await run(item)
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, work))
}

/** How many batches to ask about at once, each of which may call more than once */
const CONCURRENCY = 4

const runFile = promisify(execFile)

const ATTEMPTS = 3

/**
 * Sends a prompt with a JSON schema for the reply, and returns the reply. Steps
 * take one, so tests can pass a fake
 */
export type AskClaude = (prompt: string, schema: object) => Promise<unknown>
