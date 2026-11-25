import { Button } from 'react-aria-components'
import { MemberOf } from './member-of.tsx'
import type { GuessIdeas as Ideas } from '~/game/game.ts'

/**
 * A row of Clades the player could guess, from the group the Clue names. Each
 * makes a Guess
 */
export const GuessIdeas = ({
  ideas: { group, clades },
  onGuess,
}: {
  ideas: Ideas
  onGuess: (idea: { ott: number; name: string }) => void
}) => (
  <div className='flex flex-col gap-1.5'>
    <p className='px-1 text-sm text-muted'>
      Need an idea? Guess {group.isCollective && `something `}
      <MemberOf name={group} />:
    </p>
    <ul className='-mx-4 flex scroll-fade-x [scrollbar-width:none] gap-2 overflow-x-auto px-4'>
      {clades.map(({ ott, name, isScientific }) => (
        <li key={ott} className='shrink-0'>
          <Button
            onPress={() => {
              onGuess({ ott, name })
            }}
            className='flex h-11 items-center rounded-full border border-line bg-white px-3.5 text-sm whitespace-nowrap text-ink focus-ring data-hovered:border-accent data-hovered:bg-accent-soft'
          >
            {isScientific ? <em>{name}</em> : name}
          </Button>
        </li>
      ))}
    </ul>
  </div>
)
