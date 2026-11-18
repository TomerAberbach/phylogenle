import { useMemo, useState } from 'react'
import {
  ComboBox,
  Input,
  ListBox,
  ListBoxItem,
  Popover,
  useFilter,
} from 'react-aria-components'
import type { GuessName } from '~/game.ts'

const MAX_SUGGESTIONS = 8

type Suggestion = { id: string; name: string; ott: number }

// A text box that suggests the names of Clades as the player types, above
// the box, so the Chronogram stays in view with a phone's keyboard open. Give
// it a new key after each Guess, which empties it and closes the suggestions
// and a phone's keyboard, so the new Guess shows on the Chronogram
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
  const { startsWith, contains } = useFilter({ sensitivity: `base` })

  const suggestions = useMemo((): Suggestion[] => {
    const query = inputValue.trim()
    if (query === ``) {
      return []
    }
    const prefixMatches = names.filter(([name]) => startsWith(name, query))
    const otherMatches = names.filter(
      ([name]) => !startsWith(name, query) && contains(name, query),
    )
    return [...prefixMatches, ...otherMatches]
      .slice(0, MAX_SUGGESTIONS)
      .map(([name, ott]) => ({ id: `${ott}:${name}`, name, ott }))
  }, [names, inputValue, startsWith, contains])

  return (
    <ComboBox
      aria-label='Guess a clade'
      items={suggestions}
      inputValue={inputValue}
      onInputChange={setInputValue}
      menuTrigger='input'
      // Opens as the player types, before the suggestions for the new text
      // render
      allowsEmptyCollection
      disabledKeys={suggestions
        .filter(({ ott }) => guessedOtts.has(ott))
        .map(({ id }) => id)}
      // Kept empty, since a chosen name becomes a Guess and clears the box
      value={null}
      onChange={key => {
        const suggestion = suggestions.find(({ id }) => id === key)
        if (suggestion) {
          onGuess(suggestion.ott)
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
        <ListBox<Suggestion>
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
