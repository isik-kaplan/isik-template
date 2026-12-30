import { ANY_DAY, daysAsked{% if cookiecutter.offline != "excluded" %}, onThese{% endif %} } from '@/lib/days'

jest.mock('@/lib/age', () => ({ deviceTimeZone: () => 'Asia/Tokyo' }))

it.each([
  [ANY_DAY, {}],
  [{ from: '2026-10-30', until: '' }, { happened_from: '2026-10-30' }],
  [{ from: '', until: '2026-10-30' }, { happened_until: '2026-10-30' }],
  [
    { from: '2026-10-29', until: '2026-10-30' },
    { happened_from: '2026-10-29', happened_until: '2026-10-30' },
  ],
])('asks for %j as the API takes it', (days, asked) => expect(daysAsked(days)).toEqual(asked))
{%- if cookiecutter.offline != "excluded" %}

// 20:00 UTC on the 29th is the 30th already in Tokyo.
it.each([
  [ANY_DAY, true],
  [{ from: '2026-10-30', until: '2026-10-30' }, true],
  [{ from: '2026-10-30', until: '' }, true],
  [{ from: '', until: '2026-10-30' }, true],
  [{ from: '2026-10-31', until: '' }, false],
  [{ from: '', until: '2026-10-29' }, false],
])('knows whether a moment is on %j here', (days, on) => expect(onThese(days, '2026-10-29T20:00:00Z')).toBe(on))
{%- endif %}
