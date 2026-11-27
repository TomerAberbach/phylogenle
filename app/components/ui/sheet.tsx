import type { ReactNode } from 'react'
import {
  Button,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components'
import { CloseIcon } from './icons.tsx'

/**
 * A dialog over a dimmed page, closed by its button, Escape, or a tap
 * outside. It rises from the bottom on a phone and sits centered on a wider
 * screen
 */
export const Sheet = ({
  title,
  children,
  isOpen,
  onOpenChange,
}: {
  title: string
  children: ReactNode
  /** Whether it's open, unless a `DialogTrigger` around it says */
  isOpen?: boolean
  onOpenChange?: (isOpen: boolean) => void
}) => (
  <ModalOverlay
    isDismissable
    isOpen={isOpen}
    onOpenChange={onOpenChange}
    className='fixed inset-0 z-10 flex items-end justify-center bg-ink/45 pt-12 sm:items-center sm:p-6'
  >
    <Modal className='max-h-full w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white px-4 pt-4 pb-6 sm:max-w-lg sm:rounded-3xl sm:px-5 sm:pb-5'>
      <Dialog className='flex flex-col gap-4 outline-none'>
        <div className='flex items-center justify-between'>
          <Heading slot='title' className='text-xl font-bold'>
            {title}
          </Heading>
          <Button
            slot='close'
            aria-label='Close'
            className='flex size-11 items-center justify-center rounded-full bg-era text-ink focus-ring'
          >
            <CloseIcon />
          </Button>
        </div>
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
)
