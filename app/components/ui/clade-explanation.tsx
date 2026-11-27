import type { ReactNode } from 'react'
import { Button, Link } from 'react-aria-components'
import { TEXT_BUTTON_CLASSES } from './button-classes.ts'
import { ExternalLinkIcon } from './icons.tsx'
import { writeCommonsUrl, writeWikipediaUrl } from './wikipedia.ts'
import type { ExplanationView } from '~/game/game.ts'
import { useExplanation } from '~/player/explanations.ts'

/** A Clade's name over its Explanation, as a popover shows them */
export const TitledExplanation = ({
  ott,
  title,
  children,
}: {
  ott: number
  title: string
  /** What goes between them */
  children?: ReactNode
}) => (
  <div className='flex flex-col gap-2'>
    <span className='text-base font-semibold'>{title}</span>
    {children}
    <CladeExplanation ott={ott} />
  </div>
)

/** A Clade's Explanation, with its Photos and its Wikipedia article */
export const CladeExplanation = ({ ott }: { ott: number }) => (
  // A new Clade starts over, so the last one's text never shows under its name
  <LoadedExplanation key={ott} ott={ott} />
)

const LoadedExplanation = ({ ott }: { ott: number }) => {
  const explanation = useExplanation(ott)
  switch (explanation.status) {
    case `loading`:
      return <LoadingExplanation />
    case `failed`:
      return (
        <p>
          Couldn’t load this.{` `}
          <Button onPress={explanation.retry} className={TEXT_BUTTON_CLASSES}>
            Try again
          </Button>
        </p>
      )
    case `loaded`:
      return <ExplanationBody explanation={explanation.view} />
  }
}

/**
 * As tall as most Explanations, so a popover opens on the side that has room
 * for one instead of jumping there once it loads
 */
const LoadingExplanation = () => (
  <div aria-busy className='flex flex-col gap-2.5'>
    <p className='h-10 text-muted'>Loading…</p>
    <div className='h-24 rounded-lg bg-era' />
    <div className='h-15' />
  </div>
)

const ExplanationBody = ({
  explanation: { sentence, photos, article },
}: {
  explanation: ExplanationView
}) => (
  <div className='flex flex-col gap-2.5'>
    {sentence && <p>{sentence}</p>}
    {photos.length > 0 && (
      <ul className='flex gap-2'>
        {photos.map(photo => (
          <li key={photo.file} className='min-w-0 flex-1'>
            <ExplanationPhoto photo={photo} />
          </li>
        ))}
      </ul>
    )}
    {article && (
      <Link
        href={writeWikipediaUrl(article)}
        target='_blank'
        className='inline-flex items-center gap-1 self-start font-semibold text-accent underline underline-offset-2 focus-ring'
      >
        Wikipedia
        <ExternalLinkIcon />
      </Link>
    )}
  </div>
)

/**
 * A Photo, named, with a link to its page on Wikimedia Commons, which credits
 * its author and license
 */
const ExplanationPhoto = ({
  photo: { file, thumbnailUrl, name, isScientific },
}: {
  photo: ExplanationView[`photos`][number]
}) => (
  <figure className='flex flex-col gap-0.5'>
    <img
      src={thumbnailUrl}
      alt={name}
      className='h-24 w-full rounded-lg bg-era object-cover'
    />
    <figcaption className='flex flex-col'>
      <span className='line-clamp-2 leading-tight font-semibold'>
        {isScientific ? <em>{name}</em> : name}
      </span>
      <Link
        href={writeCommonsUrl(file)}
        target='_blank'
        aria-label={`Credit and license for the photo of ${name}, on Wikimedia Commons`}
        className='self-start rounded-sm text-2xs focus-ring'
      >
        Photo credit
      </Link>
    </figcaption>
  </figure>
)
