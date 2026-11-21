import { Link } from 'react-aria-components'
import { href } from 'react-router'
import { PRIMARY_BUTTON_CLASSES } from './button-classes.ts'

/** A button that links to today's Puzzle */
export const PlayTodayLink = () => (
  <Link href={href(`/`)} className={`mt-1.5 ${PRIMARY_BUTTON_CLASSES}`}>
    Play today’s puzzle
  </Link>
)
