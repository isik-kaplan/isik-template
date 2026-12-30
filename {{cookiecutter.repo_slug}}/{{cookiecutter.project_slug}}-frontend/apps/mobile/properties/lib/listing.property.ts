import { type Days, daysAsked{% if cookiecutter.offline != "excluded" %}, onThese{% endif %} } from '@/lib/days'
import i18n from '@/lib/i18n'
import { noticeStep } from '@/lib/noticeStep'
import { parsed } from '@/lib/settings'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import fc from 'fast-check'

const day = fc
  .integer({ min: 0, max: 60 })
  .map((number) => new Date(Date.UTC(2026, 9, 1 + number)).toISOString().slice(0, 10))
const end = fc.oneof(day, fc.constant(''))
const days: fc.Arbitrary<Days> = fc
  .record({ from: end, until: end })
  .filter(({ from, until }) => until === '' || from <= until)

it('asks for the ends there are, and no others', () => {
  fc.assert(
    fc.property(days, ({ from, until }) => {
      const asked = daysAsked({ from, until })
      expect([asked.happened_from ?? '', asked.happened_until ?? '']).toEqual([from, until])
      expect(Object.keys(asked)).toHaveLength(Number(from !== '') + Number(until !== ''))
    })
  )
})
{%- if cookiecutter.offline != "excluded" %}

it('knows the days between its ends, both included', () => {
  fc.assert(
    fc.property(days, day, (those, on) => {
      const [year, month, date] = on.split('-').map(Number)
      const noonHere = new Date(year, month - 1, date, 12).toISOString()
      expect(onThese(those, noonHere)).toBe(
        (those.from === '' || those.from <= on) && (those.until === '' || on <= those.until)
      )
    }),
    {
      examples: [
        [{ from: '', until: '' }, '2026-10-05'],
        [{ from: '2026-10-05', until: '2026-10-05' }, '2026-10-05'],
        [{ from: '2026-10-05', until: '' }, '2026-10-04'],
        [{ from: '', until: '2026-10-05' }, '2026-10-06'],
      ],
    }
  )
})
{%- endif %}

it('leads from a notification to a place in the app, or nowhere', () => {
  const some = fc.option(fc.stringMatching(/^[a-z]{1,8}$/), { nil: null })
  const kind = fc.constantFrom('application_reviewed', 'account_changed', 'second_factor_reset', 'yours')
  fc.assert(
    fc.property(kind, some, some, (kind, variant, subject_id) => {
      const step = noticeStep({ kind, variant, subject_id } as ApiType<'InboxItem'>, i18n.t)
      if (step) expect([step.href.startsWith('/profile/'), step.label !== '']).toEqual([true, true])
      if (kind === 'yours') expect(step).toBeNull()
    }),
    {
      examples: [
        ['application_reviewed', null, 'a'],
        ['application_reviewed', null, null],
      ],
    }
  )
})

it('takes a number for a number, and leaves none there is to the backend', () => {
  const setting = (type: string) => ({ type }) as unknown as ApiType<'Setting'>
  fc.assert(
    fc.property(fc.constantFrom('int', 'float'), fc.integer(), (type, number) => {
      expect(parsed(setting(type), String(number))).toBe(number)
      expect(parsed(setting(type), ' ')).toBe(' ')
    }),
    {
      examples: [
        ['int', 1],
        ['float', 1],
      ],
    }
  )
})
