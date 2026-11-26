import { forEachQueryBatch } from './sparql.ts'

/** A Wikidata item, such as `Q140`, and a value of one of its statements */
export type Statement = [item: string, value: string]

/**
 * Returns the statements of each key, an item or a value. Takes those of keys
 * asked about before from `saved`, queries the rest in batches, and passes
 * each batch's answers to `save`, with none for a key without statements, so
 * an interrupted run keeps them. Logs each batch's range after `label`
 */
export const queryMissing = async ({
  label,
  keys,
  saved,
  keyOf,
  query,
  save,
}: {
  label: string
  keys: readonly string[]
  saved: ReadonlyMap<string, Statement[]>
  keyOf: (statement: Statement) => string
  query: (batch: string[]) => Promise<Statement[]>
  save: (answers: ReadonlyMap<string, Statement[]>) => void
}): Promise<Statement[]> => {
  const distinct = [...new Set(keys)]
  const statements = distinct.flatMap(key => saved.get(key) ?? [])
  const missing = distinct.filter(key => !saved.has(key))
  await forEachQueryBatch(missing, label, async batch => {
    const found = Map.groupBy(await query(batch), keyOf)
    const answers = new Map(batch.map(key => [key, found.get(key) ?? []]))
    save(answers)
    for (const answer of answers.values()) {
      statements.push(...answer)
    }
  })
  return statements
}
