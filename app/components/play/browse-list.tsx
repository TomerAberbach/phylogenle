import { useState } from 'react'
import { Button, DialogTrigger } from 'react-aria-components'
import { Sheet } from '../ui/sheet.tsx'
import { writeWikipediaUrl } from '../ui/wikipedia.ts'
import type { BrowseList, NameInSentence } from '~/game/game.ts'

/**
 * The name of the group the Clue names, which opens its Browse list. Tapping a
 * name in the list guesses that Clade and closes it. Clades already guessed
 * drop out of it
 */
export const BrowseButton = ({
  list: { group, branches },
  guessedOtts,
  onGuess,
}: {
  list: BrowseList
  guessedOtts: ReadonlySet<number>
  onGuess: (ott: number, name: string) => void
}) => {
  const [isOpen, setIsOpen] = useState(false)
  const title = `Browse ${group.isCollective ? `the ` : ``}${group.text}`
  return (
    <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
      <Button
        aria-label={title}
        className='rounded-sm text-left font-bold underline underline-offset-2 focus-ring'
      >
        <GroupName name={group} />
        <span aria-hidden>{`\u{A0}›`}</span>
      </Button>
      <Sheet title={title}>
        <p className='text-sm text-muted'>
          Tap a name to guess it. The mystery clade may be one of them.
        </p>
        <div className='flex flex-col gap-3'>
          {branches
            .map(members => members.filter(({ ott }) => !guessedOtts.has(ott)))
            .filter(members => members.length > 0)
            .map(members => (
              <ul
                key={members[0]!.ott}
                className='flex flex-wrap gap-1.5 border-t border-line pt-3 first:border-t-0 first:pt-0'
              >
                {members.map(({ ott, name, isScientific }) => (
                  <li key={ott}>
                    <Button
                      onPress={() => {
                        setIsOpen(false)
                        onGuess(ott, name)
                      }}
                      className='min-h-9 rounded-full border border-line px-3 py-1.5 text-left text-sm focus-ring'
                    >
                      {isScientific ? <em>{name}</em> : name}
                    </Button>
                  </li>
                ))}
              </ul>
            ))}
        </div>
        {group.article && (
          <a
            href={writeWikipediaUrl(group.article)}
            className='self-start rounded-sm text-sm focus-ring'
          >
            Read about <GroupName name={group} /> on Wikipedia
          </a>
        )}
      </Sheet>
    </DialogTrigger>
  )
}

/** A group's name, in italics when it's a scientific name */
const GroupName = ({ name }: { name: NameInSentence }) =>
  name.isScientific ? <em>{name.text}</em> : name.text
