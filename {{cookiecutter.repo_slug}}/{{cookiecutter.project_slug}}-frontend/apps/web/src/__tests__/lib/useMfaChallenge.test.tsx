import { useMfaChallenge } from '@/lib/useMfaChallenge'

import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))
const browser = vi.hoisted(() => ({ passkeys: true }))
vi.mock('@isikk/core/hooks', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useBrowserSupportsPasskeys: () => browser.passkeys,
}))

const challenge = (types: string[]) => renderHook(() => useMfaChallenge({ types, redirectTo: '/' })).result

describe('useMfaChallenge', () => {
  beforeEach(() => {
    browser.passkeys = true
  })

  it.each([
    [['totp'], false, false, false],
    [['recovery_codes'], true, false, false],
    [['totp', 'recovery_codes'], false, false, true],
    [['webauthn', 'recovery_codes'], true, true, false],
    [['totp', 'recovery_codes', 'webauthn'], false, true, true],
  ])('offers what %j can answer with', (types, usesRecoveryCode, offersPasskey, offersOtherCode) => {
    const { current } = challenge(types)

    expect([current.usesRecoveryCode, current.offersPasskey, current.offersOtherCode]).toEqual([
      usesRecoveryCode,
      offersPasskey,
      offersOtherCode,
    ])
  })

  it('offers no passkey to a browser without them', () => {
    browser.passkeys = false

    expect(challenge(['webauthn']).current.offersPasskey).toBe(false)
  })

  it('lets a code be sent only once it holds more than spaces, and starts the other kind of code empty', () => {
    const result = challenge(['totp', 'recovery_codes'])
    act(() => result.current.setCode('  '))
    expect(result.current.canSubmitCode).toBe(false)
    act(() => result.current.setCode(' 1 '))
    expect(result.current.canSubmitCode).toBe(true)

    act(() => result.current.switchCode())

    expect(result.current).toMatchObject({ usesRecoveryCode: true, code: '', canSubmitCode: false })
  })
})
