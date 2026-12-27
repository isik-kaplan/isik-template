import { KeepFresh } from '@/components/app/KeepFresh'

import { render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const refresh = vi.fn()
let router = { refresh }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

describe('KeepFresh', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('reads the page again every three seconds, until it is gone', () => {
    const { unmount } = render(<KeepFresh />)
    vi.advanceTimersByTime(2999)
    expect(refresh).not.toHaveBeenCalled()
    vi.advanceTimersByTime(3001)
    expect(refresh).toHaveBeenCalledTimes(2)

    unmount()
    vi.advanceTimersByTime(9000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('goes by the router it has now', () => {
    const { rerender } = render(<KeepFresh />)
    const later = vi.fn()
    router = { refresh: later }
    rerender(<KeepFresh />)
    vi.advanceTimersByTime(3000)
    expect([refresh.mock.calls.length, later.mock.calls.length]).toEqual([0, 1])
    router = { refresh }
  })

  it('waits while nobody looks at the tab', () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    render(<KeepFresh />)
    vi.advanceTimersByTime(9000)
    expect(refresh).not.toHaveBeenCalled()
  })
})
