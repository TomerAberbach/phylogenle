import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Autocomplete,
  Button,
  Input,
  ListBox,
  ListBoxItem,
  TextField,
} from 'react-aria-components'
import { ArrowRightIcon } from '../ui/icons.tsx'
import type { GuessName } from '~/game/game.ts'

/**
 * A text box that suggests the names of Clades in one row of chips above the
 * box as the player types, so the Chronogram stays in view with a phone's
 * keyboard open. Guessed Clades drop out of the chips. The row keeps its
 * height, showing the status while the box is empty, so nothing above it
 * moves. Each Guess empties the box and closes a phone's keyboard, so the new
 * Guess shows on the Chronogram
 */
export const GuessInput = ({
  names,
  guessedOtts,
  status,
  onGuess,
}: {
  names: GuessName[]
  guessedOtts: ReadonlySet<number>
  /** What the row above the box shows while the box is empty */
  status: ReactNode
  /** Receives the Clade's OTT and the name the player picked */
  onGuess: (ott: number, name: string) => void
}) => {
  const [inputValue, setInputValue] = useState(``)
  const inputRef = useRef<HTMLInputElement>(null)
  const searchable = useMemo(
    () => names.map(([name, ott]) => ({ name, ott, key: normalize(name) })),
    [names],
  )
  const query = normalize(inputValue.trim())

  const matches = useMemo(
    () => findMatches(searchable, query, guessedOtts),
    [searchable, query, guessedOtts],
  )

  const guess = ({ ott, name }: GuessNameOption) => {
    setInputValue(``)
    // On a touch screen, closes the keyboard so the new Guess shows on the
    // Chronogram. Elsewhere, keeps the box ready for the next Guess, even
    // after a click on a suggestion
    if (matchMedia(`(pointer: coarse)`).matches) {
      inputRef.current?.blur()
    } else {
      inputRef.current?.focus()
    }
    onGuess(ott, name)
  }
  return (
    <Autocomplete inputValue={inputValue} onInputChange={setInputValue}>
      <div className='flex flex-col gap-2'>
        {/*
         * A column, so the chips' negative margins reach the screen's edges.
         * It grows for a status longer than the chips' row, such as a Refused
         * guess's, and the tree gives up the room
         */}
        <div className='flex min-h-11 flex-col justify-center'>
          {matches.kind === `blank` ? (
            status
          ) : matches.kind === `none` ? (
            <NoMatchMessage
              text={inputValue.trim()}
              guessedName={matches.guessedName}
            />
          ) : (
            <MatchChips
              matchingNames={matches.options}
              query={query}
              onGuess={guess}
            />
          )}
        </div>
        <div className='flex gap-2'>
          <TextField aria-label='Guess a clade' className='min-w-0 flex-1'>
            <Input
              ref={inputRef}
              maxLength={MAX_TYPED_LENGTH}
              placeholder='Guess a clade, like “sharks”'
              className='h-12.5 w-full scroll-mb-2.5 rounded-full border border-muted bg-white px-4.5 text-base text-ink outline-none placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent'
            />
          </TextField>
          <Button
            aria-label='Guess the highlighted name'
            isDisabled={matches.kind !== `options`}
            onPress={() => {
              if (matches.kind === `options`) {
                guess(matches.options[0])
              }
            }}
            className='flex size-12.5 shrink-0 items-center justify-center rounded-full bg-accent text-white focus-ring data-disabled:bg-line data-focus-visible:ring-offset-2'
          >
            <ArrowRightIcon size={22} strokeWidth={2.2} />
          </Button>
        </div>
      </div>
    </Autocomplete>
  )
}

/**
 * The Guess names that match the query, those that start with it first and
 * then those that contain it, leaving out guessed Clades. Without any, it's
 * the first guessed Clade's name that matches
 */
const findMatches = (
  searchable: SearchableName[],
  query: string,
  guessedOtts: ReadonlySet<number>,
): Matches => {
  if (query === ``) {
    return { kind: `blank` }
  }
  // One name per Clade, keyed by OTT. The names list Display names first, so
  // a Clade shows its Display name when that matches
  const prefixMatches = new Map<number, SearchableName>()
  const otherMatches = new Map<number, SearchableName>()
  let guessed: string | null = null
  for (const entry of searchable) {
    const isPrefix = entry.key.startsWith(query)
    if (!isPrefix && !entry.key.includes(query)) {
      continue
    }
    if (guessedOtts.has(entry.ott)) {
      guessed ??= entry.name
    } else if (isPrefix) {
      if (!prefixMatches.has(entry.ott)) {
        prefixMatches.set(entry.ott, entry)
        otherMatches.delete(entry.ott)
        if (prefixMatches.size === MAX_SUGGESTIONS) {
          break
        }
      }
    } else if (
      otherMatches.size < MAX_SUGGESTIONS &&
      !prefixMatches.has(entry.ott) &&
      !otherMatches.has(entry.ott)
    ) {
      otherMatches.set(entry.ott, entry)
    }
  }
  const [first, ...rest] = [...prefixMatches.values(), ...otherMatches.values()]
    .slice(0, MAX_SUGGESTIONS)
    .map(({ name, ott }) => ({ id: `${ott}:${name}`, name, ott }))
  return first
    ? { kind: `options`, options: [first, ...rest] }
    : { kind: `none`, guessedName: guessed }
}

/** Why the typed text matches no Guess name the player can still pick */
const NoMatchMessage = ({
  text,
  guessedName,
}: {
  text: string
  guessedName: string | null
}) => (
  <output className='flex min-w-0 flex-col px-1 text-sm text-muted'>
    {guessedName === null ? (
      <>
        {/* The typed text truncates, keeping the row one line tall */}
        <span className='flex min-w-0 whitespace-nowrap'>
          No clade called&nbsp;
          <strong className='flex min-w-0'>
            “<span className='truncate'>{text}</span>”
          </strong>
          .
        </span>
        <span>
          Try a common name, like <strong>owls</strong>, or a scientific one.
        </span>
      </>
    ) : (
      <span className='truncate'>
        You’ve already guessed <strong>{guessedName}</strong>.
      </span>
    )}
  </output>
)

/** The matching names as one row of chips, each of which makes a Guess */
const MatchChips = ({
  matchingNames,
  query,
  onGuess,
}: {
  matchingNames: GuessNameOption[]
  query: string
  onGuess: (option: GuessNameOption) => void
}) => (
  <ListBox<GuessNameOption>
    aria-label='Matching names'
    orientation='horizontal'
    items={matchingNames}
    onAction={key => {
      const option = matchingNames.find(({ id }) => id === key)
      if (option) {
        onGuess(option)
      }
    }}
    className='-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 outline-none'
  >
    {option => (
      <ListBoxItem
        id={option.id}
        textValue={option.name}
        className='flex h-11 shrink-0 cursor-pointer items-center rounded-full border border-line bg-white px-3.5 text-sm whitespace-nowrap text-ink outline-none data-focused:border-2 data-focused:border-accent data-focused:bg-accent-soft'
      >
        <MatchedName name={option.name} query={query} />
      </ListBoxItem>
    )}
  </ListBox>
)

/**
 * The name with the typed text in bold, where normalizing the name kept its
 * length, so the match's position in it holds in the name too
 */
const MatchedName = ({ name, query }: { name: string; query: string }) => {
  const normalized = normalize(name)
  const start = normalized.indexOf(query)
  if (start === -1 || normalized.length !== name.length) {
    return <span>{name}</span>
  }
  const end = start + query.length
  return (
    <span>
      {name.slice(0, start)}
      <strong className='font-semibold'>{name.slice(start, end)}</strong>
      {name.slice(end)}
    </span>
  )
}

/** Lowercased, without accents, so "é" matches "e" */
const normalize = (text: string): string =>
  text
    .normalize(`NFD`)
    .replaceAll(/\p{Mn}/gu, ``)
    .toLowerCase()

const MAX_SUGGESTIONS = 8

/**
 * The most characters the guess box takes, past the longest Guess name, 46
 * characters in today's data
 */
const MAX_TYPED_LENGTH = 60

/** A searchable Guess name, with its normalized text */
type SearchableName = { name: string; ott: number; key: string }

/** What the typed text matches */
type Matches =
  | { kind: `blank` }
  | { kind: `options`; options: [GuessNameOption, ...GuessNameOption[]] }
  /** The text matches no Clade the player can still pick */
  | {
      kind: `none`
      /** The guessed Clade the text matches, if any */
      guessedName: string | null
    }

type GuessNameOption = { id: string; name: string; ott: number }
