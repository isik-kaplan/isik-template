import {
  NOTE_LASTS_MS,
  birthDateOf,
  birthDateRefusal,
  datePartOrder,
  deviceTimeZone,
  mayStayUnasked,
  noteTurnedAway,
  spelledOut,
  wasTurnedAway,
} from '@/lib/age'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('the note that somebody was turned away', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-03-01T12:00:00Z'))
    window.localStorage.clear()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('is not there until somebody was', () => {
    expect(wasTurnedAway()).toBe(false)
  })

  it('holds the time alone, for a day, and then goes', () => {
    noteTurnedAway()
    expect({ ...window.localStorage }).toEqual({ 'too-young': String(Date.parse('2027-03-01T12:00:00Z')) })
    expect(NOTE_LASTS_MS).toBe(86_400_000)

    vi.advanceTimersByTime(NOTE_LASTS_MS - 1)
    expect(wasTurnedAway()).toBe(true)
    vi.advanceTimersByTime(1)
    expect(wasTurnedAway()).toBe(false)
    expect(window.localStorage.getItem('too-young')).toBeNull()
  })

  it('stands aside in a browser that lets no page store anything', () => {
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        throw new DOMException('denied', 'SecurityError')
      },
    })

    noteTurnedAway()

    expect(wasTurnedAway()).toBe(false)
  })

  it('stands aside when storage is refused between reading and dropping it', () => {
    noteTurnedAway()
    vi.advanceTimersByTime(NOTE_LASTS_MS)
    const kept = window.localStorage
    let asked = 0
    vi.stubGlobal('window', {
      get localStorage(): Storage {
        if (asked++) throw new DOMException('denied', 'SecurityError')
        return kept
      },
    })

    expect(wasTurnedAway()).toBe(false)
  })
})

describe('birthDateRefusal', () => {
  it.each([
    [{ errors: [{ code: 'too_young', param: 'birth_date', message: '' }] }, 'too_young'],
    [
      {
        errors: [
          { code: 'email_taken', param: 'email', message: '' },
          { code: 'required', param: 'birth_date', message: '' },
        ],
      },
      'asked',
    ],
    [{ errors: [{ code: 'too_young', param: 'email', message: '' }] }, null],
    [{ errors: [] }, null],
    [undefined, null],
  ])('reads %o as %s', (error, expected) => {
    expect(birthDateRefusal(error)).toBe(expected)
  })
})

describe('datePartOrder', () => {
  it.each([
    ['en', ['month', 'day', 'year']],
    ['de', ['day', 'month', 'year']],
    ['ja', ['year', 'month', 'day']],
  ])('follows %s', (language, expected) => {
    expect(datePartOrder(language)).toEqual(expected)
  })
})

describe('birthDateOf', () => {
  it.each([
    [{ day: '3', month: '7', year: '2001' }, '2001-07-03'],
    [{ day: '13', month: '11', year: '2001' }, '2001-11-13'],
    [{ day: '', month: '7', year: '2001' }, ''],
    [{ day: '3', month: '', year: '2001' }, ''],
    [{ day: '3', month: '7', year: '' }, ''],
  ])('writes %o as "%s"', (parts, expected) => {
    expect(birthDateOf(parts)).toBe(expected)
  })
})

describe('spelledOut', () => {
  it.each([
    ['2001-07-03', 'en', 'July 3, 2001'],
    ['2001-07-03', 'de', '3. Juli 2001'],
    ['2001-02-30', 'en', '2001-02-30'],
    ['2001-13-01', 'en', '2001-13-01'],
    ['85-07-03', 'en', '85-07-03'],
  ])('shows %s in %s as %s', (birthDate, language, expected) => {
    expect(spelledOut(birthDate, language)).toBe(expected)
  })
})

it("names this device's own time zone", () => {
  expect(deviceTimeZone()).toBe('UTC')
})

it.each([
  ['/auth/age', true],
  ['/docs/legal/privacy-policy', true],
  ['/whats-new', true],
  ['/', false],
  ['/profile/details', false],
])('lets somebody who owes a birth date stay on %s: %s', (pathname, stays) => {
  expect(mayStayUnasked(pathname)).toBe(stays)
})
