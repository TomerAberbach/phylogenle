import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Dialog, Popover, Pressable } from 'react-aria-components'
import { CladeExplanation, TitledExplanation } from './clade-explanation.tsx'
import { EXPLANATION_POPOVER_CLASSES } from './popover-classes.ts'
import { Sheet } from './sheet.tsx'

/**
 * A Clade's name, which opens its Explanation: in a sheet on a touch screen,
 * and elsewhere in a popover, which also opens while the pointer rests on the
 * name
 */
export const CladeName = ({
  ott,
  title,
  children,
}: {
  ott: number
  /** The Clade's name on its own, which titles the Explanation */
  title: string
  children: ReactNode
}) => {
  const triggerRef = useRef<HTMLSpanElement>(null)
  /** What shows about the Clade. A `peek` closes when the pointer leaves */
  type Shown = `nothing` | `peek` | `popover` | `sheet`
  const [shown, setShown] = useState<Shown>(`nothing`)
  const { start, cancel } = useDelay()
  const close = () => {
    cancel()
    setShown(`nothing`)
  }
  const closeSoon = () => {
    start(() => {
      setShown(current => (current === `peek` ? `nothing` : current))
    }, CLOSE_DELAY)
  }
  // The focus is outside a peek, so the peek gets no key events
  useEscape(shown === `peek`, close)
  return (
    <>
      {/* A <button>'s text would wrap and truncate only as a block */}
      <Pressable
        ref={triggerRef}
        onPress={() => {
          cancel()
          setShown(
            matchMedia(`(pointer: coarse)`).matches ? `sheet` : `popover`,
          )
        }}
      >
        {/* eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- A <button> is a block */}
        <span
          role='button'
          aria-haspopup='dialog'
          onPointerEnter={event => {
            if (event.pointerType === `mouse`) {
              start(() => {
                setShown(current => (current === `nothing` ? `peek` : current))
              }, OPEN_DELAY)
            }
          }}
          onPointerLeave={closeSoon}
          className='cursor-pointer rounded-sm underline decoration-current/40 decoration-dotted decoration-1 underline-offset-3 outline-none focus-visible:ring-2 focus-visible:ring-accent'
        >
          {children}
        </span>
      </Pressable>
      <Sheet title={title} isOpen={shown === `sheet`} onOpenChange={close}>
        <CladeExplanation ott={ott} />
      </Sheet>
      <Popover
        triggerRef={triggerRef}
        isOpen={shown === `popover`}
        onOpenChange={close}
        className={EXPLANATION_POPOVER_CLASSES}
      >
        <Dialog aria-label={title} className='outline-none'>
          <TitledExplanation ott={ott} title={title} />
        </Dialog>
      </Popover>
      {/* Not modal and not a dialog, so it leaves the focus in the guess box */}
      <Popover
        isNonModal
        triggerRef={triggerRef}
        isOpen={shown === `peek`}
        onOpenChange={close}
        className={EXPLANATION_POPOVER_CLASSES}
      >
        <div onPointerEnter={cancel} onPointerLeave={closeSoon}>
          <TitledExplanation ott={ott} title={title} />
        </div>
      </Popover>
    </>
  )
}

/** Runs `onEscape` when Escape is pressed anywhere, while active */
const useEscape = (isActive: boolean, onEscape: () => void) => {
  const handleEscape = useEffectEvent(onEscape)
  useEffect(() => {
    if (!isActive) {
      return
    }
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === `Escape`) {
        handleEscape()
      }
    }
    document.addEventListener(`keydown`, handleKey)
    return () => {
      document.removeEventListener(`keydown`, handleKey)
    }
  }, [isActive])
}

/** Runs the last task started, after its delay, unless canceled first */
const useDelay = () => {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const cancel = () => {
    clearTimeout(timer.current)
  }
  useEffect(() => cancel, [])
  return {
    start: (task: () => void, delay: number) => {
      cancel()
      timer.current = setTimeout(task, delay)
    },
    cancel,
  }
}

/** How long the pointer rests on a name before it opens, in milliseconds */
const OPEN_DELAY = 400

/** Long enough to move the pointer onto the popover, in milliseconds */
const CLOSE_DELAY = 250
