import { useTotpSetup } from '@/lib/useTotpSetup'

import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))

describe('useTotpSetup', () => {
  it.each([
    ['on', { active: true, blockedReason: 'Verify first.', proveHref: '/prove' }],
    ['blocked', { active: false, blockedReason: 'Verify first.', proveHref: '/prove' }],
    ['prove', { active: false, proveHref: '/prove' }],
    ['enroll', { active: false }],
  ])('says the step is %s, whatever else comes after it', (step, options) => {
    const { result } = renderHook(() => useTotpSetup(options))

    expect(result.current.step).toBe(step)
  })

  it('lets a code be sent once something is typed', () => {
    const { result } = renderHook(() => useTotpSetup({ active: false }))
    expect(result.current.canActivate).toBe(false)

    act(() => result.current.setCode('1'))

    expect(result.current.canActivate).toBe(true)
  })
})
