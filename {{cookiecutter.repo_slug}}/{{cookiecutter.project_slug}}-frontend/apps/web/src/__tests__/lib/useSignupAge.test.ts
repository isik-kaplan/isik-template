import { noteTurnedAway } from '@/lib/age'
import { birthDateSchema, useSignupAge } from '@/lib/useSignupAge'

import { echoKeys } from '../support/translate'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const replace = vi.fn()
const router = { replace }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

const refused = (code: string, param = 'birth_date') => ({ error: { errors: [{ code, param, message: 'No.' }] } })
const typed = { birth_date: '2001-07-03' }

describe('useSignupAge', () => {
  beforeEach(() => {
    replace.mockClear()
    window.localStorage.clear()
  })

  it('sends the date and the time zone while the server asks', () => {
    const { result } = renderHook(() => useSignupAge(13))

    expect(result.current.asked).toBe(true)
    expect(result.current.sent(typed)).toEqual({ birth_date: '2001-07-03', time_zone: 'UTC' })
    expect(replace).not.toHaveBeenCalled()
  })

  it.each([null, undefined, 0])('asks nothing, and reads no note, with %s for an age', (none) => {
    noteTurnedAway()
    const { result } = renderHook(() => useSignupAge(none))

    expect(result.current.asked).toBe(false)
    expect(result.current.sent(typed)).toEqual({})
    expect(replace).not.toHaveBeenCalled()
  })

  it('stops a second try in the same browser', () => {
    noteTurnedAway()
    renderHook(() => useSignupAge(13))

    expect(replace.mock.calls).toEqual([['/auth/too-young']])
  })

  it('stops it too once the age set is known after all', () => {
    noteTurnedAway()
    const { rerender } = renderHook(({ age }) => useSignupAge(age), { initialProps: { age: null as number | null } })
    expect(replace).not.toHaveBeenCalled()

    rerender({ age: 13 })

    expect(replace.mock.calls).toEqual([['/auth/too-young']])
  })

  it('notes a refusal as too young and leaves for the page that says so', () => {
    const { result } = renderHook(() => useSignupAge(13))

    expect(result.current.onRefusal(refused('too_young'))).toBe(true)
    expect(replace.mock.calls).toEqual([['/auth/too-young']])
    expect(window.localStorage.getItem('too-young')).not.toBeNull()
  })

  it('asks after all once the server wants a date', () => {
    const { result } = renderHook(() => useSignupAge(null))

    act(() => expect(result.current.onRefusal(refused('required'))).toBe(false))

    expect(result.current.asked).toBe(true)
  })

  it('leaves every other refusal to the form', () => {
    const { result } = renderHook(() => useSignupAge(null))

    act(() => expect(result.current.onRefusal(refused('email_taken', 'email'))).toBe(false))

    expect(result.current.asked).toBe(false)
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('birthDateSchema', () => {
  it('needs a date only while one is asked for', () => {
    const missing = birthDateSchema(echoKeys, true).safeParse('')
    expect(missing.error?.issues.map(({ message }) => message)).toEqual(['auth:validationBirthDateRequired'])
    expect(birthDateSchema(echoKeys, true).safeParse('2001-07-03').success).toBe(true)
    expect(birthDateSchema(echoKeys, false).safeParse('').success).toBe(true)
  })
})
