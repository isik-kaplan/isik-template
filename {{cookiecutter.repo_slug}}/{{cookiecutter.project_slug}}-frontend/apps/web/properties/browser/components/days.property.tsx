import { useState } from 'react'

import { ActivityHeader } from '@/components/app-auth/ActivityHeader'
import { InboxHeader } from '@/components/app-auth/InboxHeader'
import { DayField } from '@/components/app/DayField'
import { DayPicker } from '@/components/app/DayPicker'
import { OneTimeSecret } from '@/components/app/OneTimeSecret'

import type { Translate } from '@/i18n/config'
import { type BrandTheme, brandThemeCss } from '@/lib/brandTheme'
import { inboxTopics } from '@/lib/inboxTopics'
import { noticeStep } from '@/lib/noticeStep'

import { dayIn, daysOf, monthAfter, monthOf, written } from '@{{ cookiecutter.repo_slug }}/api'

import { freshDom } from '../../support/dom'
import { navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const t = ((key: string) => key) as unknown as Translate
const moment = fc.date({ min: new Date('2000-01-01'), max: new Date('2100-01-01'), noInvalidDate: true })
const day = moment.map((date) => date.toISOString().slice(0, 10))
const long = (at: string) => written(at, 'en', { dateStyle: 'long' })
const TODAY = '2031-03-20'
const ofMarch = fc.integer({ min: 1, max: 20 }).map((date) => `2031-03-${String(date).padStart(2, '0')}`)

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const pickDay = (at: string) => press(new RegExp(`^${long(at)}`))

/** What was picked last, and what the picker was told. */
function picking(from: string, until: string) {
  const picked: [string, string][] = []
  function Picking() {
    const [days, setDays] = useState([from, until])
    const onPick = (first: string, last: string) => {
      picked.push([first, last])
      setDays([first, last])
    }
    return <DayPicker from={days[0]} until={days[1]} onPick={onPick} daysWithSome={async () => [TODAY]} />
  }
  render(<Picking />)
  return picked
}

describe('days', () => {
  test.prop([day, fc.integer({ min: -30, max: 30 })])('are laid out whole, and months turned both ways', (at, by) => {
    const { days, before } = daysOf(monthOf(at))
    expect(days).toContain(at)
    expect(new Set(days).size).toBe(days.length)
    expect(before).toBe((new Date(`${days[0]}T00:00:00Z`).getUTCDay() + 6) % 7)
    expect(monthAfter(monthAfter(monthOf(at), by), -by)).toBe(monthOf(at))
  })

  test.prop([moment, fc.constantFrom('Pacific/Kiritimati', 'Pacific/Pago_Pago', 'Europe/Berlin')])(
    'are never more than one off between time zones',
    (at, zone) => {
      const there = Date.parse(dayIn(zone, at)) - Date.parse(dayIn('UTC', at))
      expect(Math.abs(there)).toBeLessThanOrEqual(86_400_000)
      expect(dayIn(zone)).toMatch(/^\d{4}-\d\d-\d\d$/)
    }
  )
})

describe('picking days', () => {
  test.prop([fc.option(ofMarch, { nil: '' }), ofMarch, ofMarch, fc.boolean()], {
    examples: [
      ['', '2031-03-05', '2031-03-02', true],
      ['2031-03-04', '2031-03-05', '2031-03-09', true],
      ['2031-03-04', '2031-03-05', '2031-03-09', false],
    ],
  })('is one day, or two in order whichever way round', async (from, first, last, range) => {
    freshDom()
    vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`), toFake: ['Date'] })
    const picked = picking(from, from)
    if (range) {
      press('Add a last day')
      // With a day already there, the last is asked for at once.
      if (!from) pickDay(first)
      pickDay(last)
      const [lower, upper] = [from || first, last].sort()
      expect(picked.at(-1)).toEqual([lower, upper])
      if (lower !== upper) {
        press('Back to one day')
        expect(picked.at(-1)).toEqual([lower, lower])
      }
    } else {
      const named = from === TODAY ? 'Today' : from && written(from, 'en', { dateStyle: 'medium' })
      press(named || 'Any day')
      await act(async () => {})
      expect(screen.getByRole('button', { name: `${long(TODAY)}, has some` })).toBeTruthy()
      press('Previous month')
      press('Next month')
      pickDay(first)
      expect(picked.at(-1)).toEqual([first, first])
    }
    vi.useRealTimers()
    cleanup()
  })

  test.prop([ofMarch])('marks no day where that cannot be read, and closes with Escape', async (on) => {
    freshDom()
    vi.useFakeTimers({ now: new Date(`${TODAY}T12:00:00Z`), toFake: ['Date'] })
    const onPick = vi.fn()
    const failing = vi.fn(async () => Promise.reject(new Error('offline')))
    render(<DayPicker from={on} until={on} onPick={onPick} daysWithSome={failing} />)
    press(on === TODAY ? 'Today' : written(on, 'en', { dateStyle: 'medium' }))
    await act(async () => {})
    expect(failing).toHaveBeenCalledWith('2031-03')
    expect(screen.queryByRole('button', { name: /has some$/ })).toBeNull()
    fireEvent.keyDown(screen.getByRole('button', { name: 'Previous month' }), { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Previous month' })).toBeNull())
    expect(onPick).not.toHaveBeenCalled()
    vi.useRealTimers()
    cleanup()
  })

  test.prop([ofMarch, ofMarch, ofMarch], { examples: [['2031-03-03', '2031-03-08', '2031-03-09']] })(
    'asks for the last day again once the first is past it, and lets both go',
    (one, other, first) => {
      fc.pre(one !== other)
      freshDom()
      vi.useFakeTimers({ now: new Date('2031-04-20T12:00:00Z'), toFake: ['Date'] })
      const [from, until] = [one, other].sort()
      const picked = picking(from, until)
      press(written(until, 'en', { dateStyle: 'medium' }))
      expect(screen.getByText('Pick the last day')).toBeTruthy()
      press(written(from, 'en', { dateStyle: 'medium' }))
      press(written(from, 'en', { dateStyle: 'medium' }))
      press(written(from, 'en', { dateStyle: 'medium' }))
      pickDay(first)
      expect(picked.at(-1)).toEqual([first, until < first ? '' : until])
      press('Any day')
      expect(picked.at(-1)).toEqual(['', ''])
      press('Add a last day')
      press('Back to one day')
      expect(picked).toHaveLength(2)
      vi.useRealTimers()
      cleanup()
    }
  )

  test('goes on where the days with something cannot be read', async () => {
    freshDom()
    render(<DayPicker from="" until="" onPick={() => {}} daysWithSome={() => Promise.reject(new Error('down'))} />)
    press('Any day')
    await act(async () => {})
    expect(screen.queryByRole('button', { name: /has some/ })).toBeNull()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test.prop([ofMarch, ofMarch, fc.boolean()])('in a form offers only the days there may be', (one, other, had) => {
    freshDom()
    const [min, max] = [one, other].sort()
    const onPick = vi.fn()
    render(<DayField label="Last day" value={had ? max : ''} min={min} max={max} onPick={onPick} />)
    press(had ? `Last day: ${long(max)}` : 'Last day: Pick a day')
    const open = screen.getAllByRole<HTMLButtonElement>('button', { name: /^March \d+, 2031$/ })
    expect(open.filter(({ disabled }) => !disabled)).toHaveLength(Number(max.slice(-2)) - Number(min.slice(-2)) + 1)
    pickDay(min)
    expect(onPick).toHaveBeenCalledExactlyOnceWith(min)
  })
})

describe('narrowing a list', () => {
  test.prop([fc.constantFrom('', 'unread=true', 'topic=security', 'topic=other'), fc.boolean(), fc.boolean()], {
    examples: [
      ['unread=true', true, true],
      ['topic=other', false, false],
    ],
  })('lights the one way in force, and holds what is pressed in the address', async (asked, counted, picksDay) => {
    freshDom()
    navigation.push.mockClear()
    navigation.pathname = '/profile/notifications'
    navigation.searchParams = new URLSearchParams(asked)
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => (counted ? Response.json({ days: [] }) : Response.json({}, { status: 503 })))
    )
    const counts = counted ? ({ total: 3, unread: 1, counts: { security: 2 } } as never) : undefined
    const topics = [{ label: 'Security', count: 2, holds: { topic: 'security' } }]
    render(<InboxHeader unread={0} counts={counts} topics={topics} />)
    const lit = screen.queryAllByRole('button', { pressed: true }).map(({ textContent }) => textContent)
    const all = counted ? ['All3', 'Unread1'] : ['All', 'Unread']
    expect(lit).toEqual({ '': [all[0]], 'unread=true': [all[1]], 'topic=security': ['Security2'] }[asked] ?? [])
    if (picksDay) {
      press('Any day')
      await act(async () => {})
      press('Previous month')
      press(/ 1, \d{4}$/)
      expect(navigation.push.mock.lastCall![0]).toMatch(/happened_from=(\S+)-01&happened_until=\1-01$/)
    } else {
      press(/^Security/)
      expect(navigation.push).toHaveBeenLastCalledWith('/profile/notifications?topic=security')
    }
    navigation.pathname = '/'
    navigation.searchParams = new URLSearchParams()
  })

  test("asks for the days of the log's own person", async () => {
    freshDom()
    const fetched = vi.fn(async (_request: Request) => Response.json({ days: [] }))
    vi.stubGlobal('fetch', fetched)
    render(<ActivityHeader userId="u1" filters={[]} />)
    press('Any day')
    await waitFor(() => expect(fetched).toHaveBeenCalledOnce())
    expect(fetched.mock.calls[0][0].url).toContain('/v0/users/u1/history/days/')
  })
})

describe('where a notification leads', () => {
  const KINDS = [
    'account_changed',
    'second_factor_reset',
    'signed_out_by_policy',
    'notification_settings_forced',
    'application_reviewed',
    'one_off',
  ]
  test.prop([
    fc.constantFrom(...KINDS),
    fc.option(fc.constantFrom('password_changed', 'email_changed', 'totp_activated', 'yours'), { nil: null }),
    fc.option(fc.uuid(), { nil: null }),
  ])('is a page of this site, or nowhere', (kind, variant, subject_id) => {
    const step = noticeStep({ kind, variant, subject_id } as never, t)
    if (kind === 'one_off') expect(step).toBeNull()
    if (step) expect(step.href).toMatch(/^\/(profile|applications)\//)
    expect(Object.values(inboxTopics(t)).every((words) => words.startsWith('auth:inboxTopic'))).toBe(true)
  })
})

describe('what is shown once', () => {
  test.prop([fc.stringMatching(/^[a-z0-9_]{8,40}$/), fc.boolean()], {
    examples: [
      ['s3cret_1', true],
      ['s3cret_1', false],
    ],
  })('is copied as it is, or left to be selected', async (value, allowed) => {
    freshDom()
    const writeText = vi.fn(async () => {
      if (!allowed) throw new Error('denied')
    })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    render(<OneTimeSecret value={value} />)
    press('Copy')
    await waitFor(() => (allowed ? screen.getByText('Copied') : expect(toast.error).toHaveBeenCalled()))
    expect(writeText).toHaveBeenCalledExactlyOnceWith(value)
    // Hidden until they ask, or have to select it.
    expect(screen.queryByText(value) !== null).toBe(!allowed)
    press(allowed ? 'Show' : 'Hide')
    expect(screen.queryByText(value) !== null).toBe(allowed)
  })
})

describe("a project's own colours", () => {
  const colours = fc.dictionary(fc.constantFrom('primary', 'radius', 'ring'), fc.constantFrom('#036307', '0.5rem'), {
    noNullPrototype: true,
  })
  test.prop([colours, colours], {
    examples: [
      [{}, {}],
      [{ radius: '0.5rem' }, { primary: '#036307' }],
    ],
  })('are each written, and nothing where there are none', (light, dark) => {
    const css = brandThemeCss({ cssVars: { light, dark } } as BrandTheme)
    expect(css === '').toBe(Object.keys(light).length + Object.keys(dark).length === 0)
    for (const [name, value] of Object.entries({ ...light, ...dark })) expect(css).toContain(`--${name}:${value}`)
  })
})
