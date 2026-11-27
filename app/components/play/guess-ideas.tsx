import { useId } from 'react'
import { Button } from 'react-aria-components'
import {
  CHIP_CLASSES,
  CHIP_ROW_CLASSES,
  CHIP_SHORT_TEXT_CLASSES,
} from './chip-classes.ts'
import type { GuessIdeas as Ideas } from '~/game/game.ts'

/**
 * A row of Clades the player could guess. Each makes a Guess
 */
export const GuessIdeas = ({
  ideas: { from, clades },
  onGuess,
}: {
  ideas: Ideas
  onGuess: (idea: { ott: number; name: string }) => void
}) => {
  const id = useId()
  return (
    <ul
      aria-label={from === `bigger` ? `Bigger groups` : `Ideas`}
      className={CHIP_ROW_CLASSES}
    >
      {clades.map(({ ott, name, isScientific, shortText }) => (
        <li key={ott} className='shrink-0'>
          <Button
            aria-label={name}
            aria-describedby={`${id}-${ott}`}
            onPress={() => {
              onGuess({ ott, name })
            }}
            className={`${CHIP_CLASSES} focus-ring data-hovered:border-accent data-hovered:bg-accent-soft`}
          >
            <span>{isScientific ? <em>{name}</em> : name}</span>
            <span id={`${id}-${ott}`} className={CHIP_SHORT_TEXT_CLASSES}>
              {shortText}
            </span>
          </Button>
        </li>
      ))}
    </ul>
  )
}
