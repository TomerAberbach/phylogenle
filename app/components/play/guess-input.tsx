import { useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Autocomplete,
  Button,
  Input,
  ListBox,
  ListBoxItem,
  Text,
  TextField,
} from 'react-aria-components'
import { TEXT_BUTTON_CLASSES } from '../ui/button-classes.ts'
import { ArrowRightIcon } from '../ui/icons.tsx'
import {
  CHIP_CLASSES,
  CHIP_ROW_CLASSES,
  CHIP_SHORT_TEXT_CLASSES,
} from './chip-classes.ts'
import { GuessIdeas } from './guess-ideas.tsx'
import { findMatches, normalizeQuery, toSearchable } from './match-names.ts'
import type { GuessNameOption } from './match-names.ts'
import type { GuessIdeas as Ideas } from '~/game/game.ts'
import { useShortTexts } from '~/player/explanations.ts'
import type { GuessNames } from '~/player/guess-names.ts'

/**
 * A text box that suggests the names of Clades in one row of chips above the
 * box as the player types, so the Chronogram stays in view with a phone's
 * keyboard open. Guessed Clades drop out of the chips. While the box
 * is empty, the status and the Guess ideas show instead. Typing before the names
 * load shows a message in place of the chips. Each Guess empties the box and
 * closes a phone's keyboard, so the new Guess shows on the Chronogram
 */
export const GuessInput = ({
  guessNames,
  guessedOtts,
  ideas,
  status,
  onGuess,
}: {
  guessNames: GuessNames
  guessedOtts: ReadonlySet<number>
  /** Shown while the box is empty */
  ideas: Ideas | null
  /** What the row above the box shows while the box is empty */
  status: ReactNode
  /** Receives the Clade's OTT and the name the player picked */
  onGuess: (ott: number, name: string) => void
}) => {
  const [inputValue, setInputValue] = useState(``)
  const inputRef = useRef<HTMLInputElement>(null)
  const searchable = useMemo(
    () =>
      guessNames.status === `loaded` ? toSearchable(guessNames.names) : [],
    [guessNames],
  )
  const query = normalizeQuery(inputValue)
  const shortTexts = useShortTexts()

  const matches = useMemo(
    () => findMatches(searchable, query, guessedOtts),
    [searchable, query, guessedOtts],
  )

  const guess = ({ ott, name }: Pick<GuessNameOption, `ott` | `name`>) => {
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
         * It grows for a status longer than the chips' row, such as an
         * Uncounted guess's, and the tree gives up the room
         */}
        <div className='flex min-h-13 flex-col justify-center'>
          {matches.kind === `blank` ? (
            <div className='flex flex-col gap-2'>
              {status}
              {ideas && <GuessIdeas ideas={ideas} onGuess={guess} />}
            </div>
          ) : guessNames.status === `loaded` ? (
            matches.kind === `none` ? (
              <NoMatchMessage
                text={inputValue.trim()}
                guessedName={matches.guessedName}
              />
            ) : (
              <MatchChips
                matchingNames={matches.options}
                shortTexts={shortTexts}
                onGuess={guess}
              />
            )
          ) : (
            <NamesMessage
              guessNames={guessNames}
              onRetry={() => {
                // The button goes away, so the focus would be lost
                inputRef.current?.focus()
              }}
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

/** Why the names can't be searched yet */
const NamesMessage = ({
  guessNames,
  onRetry,
}: {
  guessNames: Exclude<GuessNames, { status: `loaded` }>
  /** Runs after a retry starts */
  onRetry: () => void
}) => (
  <div className='flex items-center gap-2 px-1 text-sm text-muted'>
    <output>
      {guessNames.status === `loading`
        ? `Loading names…`
        : `Couldn’t load the names.`}
    </output>
    {guessNames.status === `failed` && (
      <Button
        onPress={() => {
          guessNames.retry()
          onRetry()
        }}
        className={TEXT_BUTTON_CLASSES}
      >
        Try again
      </Button>
    )}
  </div>
)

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
  shortTexts,
  onGuess,
}: {
  matchingNames: GuessNameOption[]
  /** Each Clade's short text, by OTT */
  shortTexts: ReadonlyMap<number, string>
  onGuess: (option: GuessNameOption) => void
}) => (
  <ListBox<GuessNameOption>
    aria-label='Matching names'
    orientation='horizontal'
    items={matchingNames}
    dependencies={[shortTexts]}
    onAction={key => {
      const option = matchingNames.find(({ id }) => id === key)
      if (option) {
        onGuess(option)
      }
    }}
    className={`${CHIP_ROW_CLASSES} outline-none`}
  >
    {option => (
      <ListBoxItem
        id={option.id}
        textValue={option.name}
        className={`${CHIP_CLASSES} outline-none data-focused:border-accent data-focused:bg-accent-soft data-focused:ring-1 data-focused:ring-accent data-focused:ring-inset`}
      >
        <Text slot='label'>
          <MatchedName name={option.name} match={option.match} />
        </Text>
        <Text slot='description' className={CHIP_SHORT_TEXT_CLASSES}>
          {shortTexts.get(option.ott)}
        </Text>
      </ListBoxItem>
    )}
  </ListBox>
)

/** The name with the matched text in bold, where its position is known */
const MatchedName = ({
  name,
  match,
}: Pick<GuessNameOption, `name` | `match`>) => {
  if (!match) {
    return <span>{name}</span>
  }
  const { start, length } = match
  const end = start + length
  return (
    <span>
      {name.slice(0, start)}
      <strong className='font-semibold'>{name.slice(start, end)}</strong>
      {name.slice(end)}
    </span>
  )
}

/**
 * The most characters the guess box takes, past the longest Guess name, 46
 * characters in today's data
 */
const MAX_TYPED_LENGTH = 60
