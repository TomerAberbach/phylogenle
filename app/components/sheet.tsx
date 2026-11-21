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
 * A dialog that rises from the bottom over a dimmed page, closed by its
 * button, Escape, or a tap outside
 */
export const Sheet = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => (
  <ModalOverlay
    isDismissable
    className='fixed inset-0 z-10 flex items-end justify-center bg-ink/45 pt-12'
  >
    <Modal className='max-h-full w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white px-4 pt-4 pb-6'>
      <Dialog className='flex flex-col gap-4 outline-none'>
        <div className='flex items-center justify-between'>
          <Heading slot='title' className='text-xl font-bold'>
            {title}
          </Heading>
          <Button
            slot='close'
            aria-label='Close'
            className='flex size-11 items-center justify-center rounded-full bg-era text-ink outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent'
          >
            <CloseIcon />
          </Button>
        </div>
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
)
