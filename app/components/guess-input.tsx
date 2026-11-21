import { useMemo, useState } from 'react'
import {
  Autocomplete,
  Input,
  ListBox,
  ListBoxItem,
  TextField,
} from 'react-aria-components'
import type { GuessName } from '~/game.ts'

const MAX_SUGGESTIONS = 8

type GuessNameOption = { id: string; name: string; ott: number }

/** Lowercased, without accents, so "é" matches "e" */
const normalize = (text: string): string =>
  text
    .normalize(`NFD`)
    .replaceAll(/\p{Mn}/gu, ``)
    .toLowerCase()

/**
 * A text box that suggests the names of Clades in one row of chips above the
 * box as the player types, so the Chronogram stays in view with a phone's
 * keyboard open. Give it a new key after each Guess. The new key empties the
 * box and closes a phone's keyboard, so the new Guess shows on the Chronogram
 */
export const GuessInput = ({
  names,
  guessedOtts,
  onGuess,
}: {
  names: GuessName[]
  guessedOtts: ReadonlySet<number>
  /** Receives the Clade's OTT and the name the player picked */
  onGuess: (ott: number, name: string) => void
}) => {
  const [inputValue, setInputValue] = useState(``)
  const searchable = useMemo(
    () => names.map(([name, ott]) => ({ name, ott, key: normalize(name) })),
    [names],
  )

  // Names that start with the text come first, then names that contain it
  const matchingNames = useMemo((): GuessNameOption[] => {
    const query = normalize(inputValue.trim())
    if (query === ``) {
      return []
    }
    const prefixMatches: typeof searchable = []
    const otherMatches: typeof searchable = []
    for (const entry of searchable) {
      if (entry.key.startsWith(query)) {
        prefixMatches.push(entry)
        if (prefixMatches.length === MAX_SUGGESTIONS) {
          break
        }
      } else if (
        otherMatches.length < MAX_SUGGESTIONS &&
        entry.key.includes(query)
      ) {
        otherMatches.push(entry)
      }
    }
    return [...prefixMatches, ...otherMatches]
      .slice(0, MAX_SUGGESTIONS)
      .map(({ name, ott }) => ({ id: `${ott}:${name}`, name, ott }))
  }, [searchable, inputValue])

  const query = normalize(inputValue.trim())
  return (
    <Autocomplete inputValue={inputValue} onInputChange={setInputValue}>
      <div className='flex flex-col gap-2'>
        <TextField aria-label='Guess a clade' className='w-full'>
          <Input
            placeholder='Name a clade, like “sharks”'
            className='h-12 w-full rounded-full border border-muted bg-white px-5 text-base text-ink outline-none placeholder:text-muted focus:border-accent focus:ring-1 focus:ring-accent'
          />
        </TextField>
        {query === `` ? null : (
          <ListBox<GuessNameOption>
            aria-label='Matching names'
            orientation='horizontal'
            items={matchingNames}
            disabledKeys={matchingNames
              .filter(({ ott }) => guessedOtts.has(ott))
              .map(({ id }) => id)}
            onAction={key => {
              const option = matchingNames.find(({ id }) => id === key)
              if (option) {
                onGuess(option.ott, option.name)
              }
            }}
            renderEmptyState={() => (
              <p className='flex h-11 items-center px-1 text-sm text-muted'>
                No matches
              </p>
            )}
            // Above the box, though it follows the box for screen readers
            className='order-first flex [scrollbar-width:none] gap-2 overflow-x-auto outline-none'
          >
            {option => (
              <ListBoxItem
                id={option.id}
                textValue={option.name}
                className='flex h-11 shrink-0 cursor-default items-center gap-1.5 rounded-full border border-line bg-white px-3.5 text-sm whitespace-nowrap text-ink outline-none data-disabled:text-muted data-focused:border-accent data-focused:bg-accent-soft'
              >
                {({ isDisabled }) => (
                  <>
                    <MatchedName name={option.name} query={query} />
                    {isDisabled ? (
                      <span className='text-xs'>guessed</span>
                    ) : null}
                  </>
                )}
              </ListBoxItem>
            )}
          </ListBox>
        )}
      </div>
    </Autocomplete>
  )
}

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
