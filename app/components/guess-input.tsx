import { useMemo, useState } from 'react'
import {
  ComboBox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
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
 * A text box that suggests the names of Clades above the box as the player
 * types, so the Chronogram stays in view with a phone's keyboard open. Give it
 * a new key after each Guess. The new key empties the box and closes the
 * list and a phone's keyboard, so the new Guess shows on the Chronogram
 */
export const GuessInput = ({
  names,
  guessedOtts,
  onGuess,
}: {
  names: GuessName[]
  guessedOtts: ReadonlySet<number>
  onGuess: (ott: number) => void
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

  return (
    <ComboBox
      aria-label='Guess a clade'
      items={matchingNames}
      inputValue={inputValue}
      onInputChange={setInputValue}
      menuTrigger='input'
      // Opens as the player types, before the matching names for the new text
      // render
      allowsEmptyCollection
      disabledKeys={matchingNames
        .filter(({ ott }) => guessedOtts.has(ott))
        .map(({ id }) => id)}
      // Kept empty, since a chosen name becomes a Guess
      value={null}
      onChange={key => {
        const option = matchingNames.find(({ id }) => id === key)
        if (option) {
          onGuess(option.ott)
        }
      }}
      className='w-full'
    >
      <Input
        placeholder='Name a clade, like “sharks”'
        className='h-12 w-full rounded-full border border-muted bg-white px-5 text-base text-ink outline-none placeholder:text-muted focus:border-2 focus:border-accent'
      />
      <Popover
        placement='top'
        offset={6}
        className='w-(--trigger-width) rounded-xl border border-line bg-white shadow-lg'
      >
        <ListBox<GuessNameOption>
          className='max-h-80 overflow-auto p-1 outline-none'
          renderEmptyState={() => (
            <p className='px-3 py-2 text-sm text-muted'>No matches</p>
          )}
        >
          {suggestion => (
            <ListBoxItem
              id={suggestion.id}
              textValue={suggestion.name}
              className='flex min-h-11 cursor-default items-center justify-between rounded-lg px-3 text-ink outline-none data-disabled:text-muted data-focused:bg-accent-soft'
            >
              {({ isDisabled }) => (
                <>
                  <span>{suggestion.name}</span>
                  {isDisabled ? <span className='text-xs'>guessed</span> : null}
                </>
              )}
            </ListBoxItem>
          )}
        </ListBox>
      </Popover>
    </ComboBox>
  )
}
