import type { ReactNode } from 'react'
import {
  Button,
  Dialog,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components'

/**
 * A dialog over a dimmed page, closed by its button, Escape, or a click
 * outside
 */
export const ModalDialog = ({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) => (
  <ModalOverlay
    isDismissable
    className='fixed inset-0 z-10 flex items-center justify-center bg-ink/40 p-4'
  >
    <Modal className='w-full max-w-md rounded-2xl bg-white p-5 shadow-xl'>
      <Dialog className='flex flex-col gap-4 outline-none'>
        <div className='flex items-center justify-between'>
          <Heading slot='title' className='text-xl font-bold'>
            {title}
          </Heading>
          <Button
            slot='close'
            className='min-h-11 rounded-full px-3 text-sm font-medium text-muted outline-none data-focus-visible:ring-2 data-focus-visible:ring-accent'
          >
            Close
          </Button>
        </div>
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>
)
