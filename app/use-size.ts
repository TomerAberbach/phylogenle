import { useLayoutEffect, useState } from 'react'
import type { RefObject } from 'react'

/** The element's size in pixels, kept up to date as it changes */
export const useSize = (
  ref: RefObject<HTMLElement | null>,
): { width: number; height: number } => {
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      setSize({ width, height })
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [ref])
  return size
}
