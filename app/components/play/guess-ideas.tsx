import { Button } from 'react-aria-components'
import { CHIP_CLASSES, CHIP_ROW_CLASSES } from './chip-classes.ts'
import { MemberOf } from './member-of.tsx'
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
}) => (
  <div className='flex flex-col gap-1.5'>
    <p className='px-1 text-sm text-muted'>
      Need an idea? Guess{` `}
      {from.kind === `group` ? (
        <>
          {from.group.isCollective && `something `}
          <MemberOf name={from.group} />
        </>
      ) : from.kind === `tree` ? (
        `one of these`
      ) : (
        `a bigger group`
      )}
      :
    </p>
    <ul className={CHIP_ROW_CLASSES}>
      {clades.map(({ ott, name, isScientific }) => (
        <li key={ott} className='shrink-0'>
          <Button
            onPress={() => {
              onGuess({ ott, name })
            }}
            className={`${CHIP_CLASSES} focus-ring data-hovered:border-accent data-hovered:bg-accent-soft`}
          >
            {isScientific ? <em>{name}</em> : name}
          </Button>
        </li>
      ))}
    </ul>
  </div>
)
