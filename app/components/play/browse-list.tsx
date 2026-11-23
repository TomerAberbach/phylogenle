import { useState } from 'react'
import { Button, DialogTrigger } from 'react-aria-components'
import { Sheet } from '../ui/sheet.tsx'
import type { BrowseList, BrowseName } from '~/game/game.ts'

/**
 * A button that opens the Browse list of the group the Clue names. Tapping a
 * name in it guesses that Clade and closes the list. Clades already guessed
 * drop out of it
 */
export const BrowseButton = ({
  list,
  guessedOtts,
  onGuess,
}: {
  list: BrowseList
  guessedOtts: ReadonlySet<number>
  onGuess: (ott: number, name: string) => void
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const groupName = `${list.group.isCollective ? `the ` : ``}${list.group.text}`
  const guess = ({ ott, name }: BrowseName) => {
    setIsOpen(false)
    onGuess(ott, name)
  }
  const branches = list.branches
    .map(({ clade, members }) => ({
      clade,
      members: members.filter(({ ott }) => !guessedOtts.has(ott)),
    }))
    .filter(
      ({ clade, members }) =>
        members.length > 0 || (clade !== null && !guessedOtts.has(clade.ott)),
    )
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button className='font-semibold whitespace-nowrap underline underline-offset-2 focus-ring'>
        Browse {groupName}
      </Button>
      <Sheet title={`Browse ${groupName}`}>
        <p className='text-sm text-muted'>
          Tap a name to guess it. The mystery clade may be one of them.
        </p>
        <div className='flex flex-col gap-3'>
          {branches.map(({ clade, members }, index) => (
            <section
              key={clade?.ott ?? `branch-${index}`}
              className='flex flex-col gap-1.5 border-t border-line pt-3 first:border-t-0 first:pt-0'
            >
              {clade && (
                <h3>
                  {guessedOtts.has(clade.ott) ? (
                    <span className='text-sm font-semibold text-muted'>
                      <BrowseNameText name={clade} />
                    </span>
                  ) : (
                    <Button
                      onPress={() => guess(clade)}
                      className='rounded-sm text-sm font-semibold underline underline-offset-2 focus-ring'
                    >
                      <BrowseNameText name={clade} />
                    </Button>
                  )}
                </h3>
              )}
              {members.length > 0 && (
                <ul className='flex flex-wrap gap-1.5'>
                  {members.map(member => (
                    <li key={member.ott}>
                      <Button
                        onPress={() => guess(member)}
                        className='min-h-9 rounded-full border border-line px-3 py-1.5 text-sm focus-ring'
                      >
                        <BrowseNameText name={member} />
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </Sheet>
    </DialogTrigger>
  )
}

/** A Display name, in italics when it's a scientific name */
const BrowseNameText = ({ name }: { name: BrowseName }) =>
  name.isScientific ? <em>{name.name}</em> : name.name
