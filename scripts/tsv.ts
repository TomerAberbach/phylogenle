import { readFileSync, writeFileSync } from 'node:fs'

// Writes rows under a header row. Tabs and line breaks inside a value become
// spaces, so every value stays in its column
export const writeTsv = (
  path: string,
  header: string[],
  rows: string[][],
): void => {
  const lines = [header, ...rows].map(row =>
    row.map(value => value.replaceAll(/[\t\r\n]/gu, ` `)).join(`\t`),
  )
  writeFileSync(path, `${lines.join(`\n`)}\n`)
}

// Reads the rows below the header row
export const readTsv = (path: string): string[][] =>
  readFileSync(path, `utf8`)
    .split(`\n`)
    .slice(1)
    .filter(line => line !== ``)
    .map(line => line.split(`\t`))
