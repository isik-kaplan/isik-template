import { useIsMobile } from '@/hooks/use-mobile'

import { act, renderHook } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

const width = (pixels: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: pixels })

describe('useIsMobile', () => {
  afterEach(() => {
    width(1024)
    vi.restoreAllMocks()
  })

  it('is narrow below 768 pixels and follows the window as it changes', () => {
    const listeners: Record<string, () => void> = {}
    const events: string[] = []
    const removed = vi.fn()
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          media: query,
          addEventListener: (event: string, listener: () => void) => {
            events.push(event)
            listeners[query] = listener
          },
          removeEventListener: removed,
        }) as unknown as MediaQueryList
    )
    width(767)
    const { result, unmount } = renderHook(() => useIsMobile())
    expect(result.current).toBe(true)
    expect(Object.keys(listeners)).toEqual(['(max-width: 767px)'])
    expect(events).toEqual(['change'])

    width(768)
    act(() => listeners['(max-width: 767px)']())
    expect(result.current).toBe(false)

    unmount()
    expect(removed).toHaveBeenCalledWith('change', listeners['(max-width: 767px)'])
  })

  it('renders wide on the server, whatever the window', () => {
    width(400)
    function Probe() {
      return String(useIsMobile())
    }
    expect(renderToString(<Probe />)).toBe('false')
  })
})
