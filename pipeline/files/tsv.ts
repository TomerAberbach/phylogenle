import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'

/** Adds rows to the file, first writing it with the header when it's missing */
export const appendTsv = (
  path: string,
  header: string[],
  rows: readonly (readonly string[])[],
): void => {
  if (!existsSync(path)) {
    writeTsv(path, header, [])
  }
  appendFileSync(path, rows.map(formatRow).join(``))
}

export const writeTsv = (
  path: string,
  header: string[],
  rows: readonly (readonly string[])[],
): void => {
  writeFileSync(path, [header, ...rows].map(formatRow).join(``))
}

export const readTsv = (path: string): string[][] =>
  parseTsv(readFileSync(path, `utf8`))

/**
 * Removes the rows below the header that `isRemoved` selects, by their values,
 * leaving every other line as it was
 */
export const removeTsvRows = (
  path: string,
  isRemoved: (row: string[]) => boolean,
): void => {
  const [header, ...lines] = readFileSync(path, `utf8`).split(/(?<=\n)/u)
  writeFileSync(
    path,
    [header, ...lines.filter(line => !isRemoved(line.split(`\t`)))].join(``),
  )
}

/**
 * Tabs and line breaks inside a value become spaces, so every value stays in
 * its column
 */
const formatRow = (row: readonly string[]): string =>
  `${row.map(value => value.replaceAll(/[\t\r\n]/gu, ` `)).join(`\t`)}\n`

/** The rows below the header row */
const parseTsv = (tsv: string): string[][] =>
  tsv
    .split(`\n`)
    .slice(1)
    .filter(line => line !== ``)
    .map(line => line.split(`\t`))
