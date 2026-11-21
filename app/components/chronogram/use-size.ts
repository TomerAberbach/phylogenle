import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

/**
 * The element's size in pixels, kept up to date as it changes. Until the
 * browser measures it, such as on the server, it's the estimate
 */
export const useSize = (
  ref: RefObject<HTMLElement | null>,
  estimate: Size,
): Size => {
  const [size, setSize] = useState(estimate)
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setSize(previous =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height },
      )
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [ref])
  return size
}

type Size = { width: number; height: number }
