import { storeAgeEntitlements } from '@/app.config'
import Home from '@/app/(authenticated)/home'
import Age from '@/app/age'
{% if cookiecutter.social_login != "excluded" -%}
import CompleteSignup from '@/app/complete-signup'
{% endif -%}
import ConfirmAge from '@/app/confirm-age'
import Signup from '@/app/signup'
import TooYoung from '@/app/too-young'
import { NOTE_LASTS_MS, birthDateOf, datePartOrder, noteTurnedAway, spelledOut, wasTurnedAway } from '@/lib/age'
import { meetAge } from '@/lib/ageGate'
import { signedInFetch } from '@/lib/session'
import { ASKED_AGAIN_AFTER_MS, storeSays } from '@/lib/storeAge'

import { allauth, json } from '../../support/auth/allauth'
import { forgetNavigation, navigation, routeParams } from '../../support/navigation'
import { kept, locked } from '../../support/store'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import * as AgeRange from 'expo-age-range'
import fc from 'fast-check'
import { Linking, Platform } from 'react-native'

let mockRegion: string | null = 'US'
jest.mock('expo-localization', () => ({
  ...jest.requireActual('expo-localization'),
  getLocales: () => (mockRegion === null ? [] : [{ regionCode: mockRegion, languageCode: 'en' }]),
}))

const iso = fc
  .date({ min: new Date('1900-01-01T00:00:00Z'), max: new Date('2030-12-31T00:00:00Z'), noInvalidDate: true })
  .map((date) => date.toISOString().slice(0, 10))
const STORE = '/v0/users/me/age/store/'
const ANSWER = '/v0/users/me/age/'

type Rules = { minimum_age: number; store_age_check: boolean; store_age_regions: string[] }
const rules = (fields: Partial<Rules> = {}): Rules => ({
  minimum_age: 13,
  store_age_check: false,
  store_age_regions: ['US'],
  ...fields,
})

/** The config with `account`, a pending provider signup, and `answer` to whatever is posted; those are kept. */
function serving(account: Partial<Rules> | null, answer: () => Response = () => json(200, {})) {
  const sent = allauth(({ method, path }) => {
    if (path.endsWith('/config')) return account ? json(200, { data: { account } }) : json(503, {})
    if (method === 'GET') return json(200, { data: { user: { email: 'a@example.test' } } })
    return answer()
  })
  return () => sent.filter(({ method }) => method !== 'GET').map(({ method, path, body }) => ({ method, path, body }))
}

function fresh() {
  forgetNavigation()
  kept.clear()
  locked.current = false
  mockRegion = 'US'
  jest.mocked(AgeRange.isEligibleForAgeFeaturesAsync).mockResolvedValue(true)
  jest.mocked(AgeRange.requestAgeSignalsAccessAsync).mockResolvedValue('SHARED')
  jest.mocked(AgeRange.requestAgeRangeAsync).mockReset().mockResolvedValue({ lowerBound: 18, upperBound: null })
}

async function enter(date: string) {
  const [year, month, day] = date.split('-')
  await fireEvent.changeText(screen.getByTestId('birth-year-input'), year)
  await fireEvent.changeText(screen.getByTestId('birth-month-input'), String(Number(month)))
  await fireEvent.changeText(screen.getByTestId('birth-day-input'), String(Number(day)))
}

const platform = Platform.OS
afterEach(() => {
  Platform.OS = platform
  jest.restoreAllMocks()
  fresh()
})

describe('a birth date as typed', () => {
  it('is written back the same, spelled out as that very day, and none while a part is missing', () => {
    fc.assert(
      fc.property(iso, (date) => {
        const [year, month, at] = date.split('-')
        const parts = { year, month: String(Number(month)), day: String(Number(at)) }
        expect(birthDateOf(parts)).toBe(date)
        for (const part of ['year', 'month', 'day']) expect(birthDateOf({ ...parts, [part]: '' })).toBe('')
        expect(spelledOut(date, 'en')).toContain(`${Number(at)}, ${Number(year)}`)
      })
    )
  })

  it('is shown as it is when no such day exists', () => {
    fc.assert(
      fc.property(fc.constantFrom('2001-02-30', '2001-13-01', '99-9-9'), (typed) => {
        expect(spelledOut(typed, 'en')).toBe(typed)
      })
    )
  })

  it('has each of its parts once, in any language', () => {
    fc.assert(
      fc.property(fc.constantFrom('en', 'de', 'ja', 'tr'), (language) => {
        expect([...datePartOrder(language)].sort()).toEqual(['day', 'month', 'year'])
      })
    )
  })
})

describe('the note that somebody was turned away', () => {
  it('stands for a day, and is gone after it; a locked phone says nothing', async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 3 * NOTE_LASTS_MS }), fc.boolean(), async (since, lock) => {
        fresh()
        const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
        locked.current = lock
        await noteTurnedAway()
        now.mockReturnValue(1_800_000_000_000 + since)
        expect(await wasTurnedAway()).toBe(!lock && since < NOTE_LASTS_MS)
        expect(kept.has('too_young')).toBe(!lock && since < NOTE_LASTS_MS)
      }),
      {
        examples: [
          [NOTE_LASTS_MS - 1, false],
          [NOTE_LASTS_MS, false],
          [0, true],
        ],
      }
    )
  })
})

describe("the store's word", () => {
  const bound = fc.option(fc.integer({ min: 0, max: 20 }), { nil: null })

  it('is read from any range, and never lets in somebody whose whole range is below the age', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('ios', 'android'), bound, bound, async (os, lowerBound, upperBound) => {
        fresh()
        Platform.OS = os as 'ios'
        jest.mocked(AgeRange.requestAgeRangeAsync).mockResolvedValue({ lowerBound, upperBound })
        const said = await storeSays(13, ['US'])
        if (lowerBound !== null && lowerBound >= 13) expect(said).toBe('old_enough')
        else if (upperBound === null) expect(said).toBe('unknown')
        else expect(said).toBe(os === 'ios' || upperBound < 13 ? 'too_young' : 'unknown')
        // Nothing of the range itself stays here.
        const stays = said === 'too_young' ? [] : [['minimumAge', 'at', 'passed'].sort()]
        expect([...kept.values()].map((value) => Object.keys(JSON.parse(value)).sort())).toEqual(stays)
      }),
      {
        examples: [
          ['ios', 13, null],
          ['ios', null, 12],
          ['android', 0, 12],
          ['android', 12, 13],
          ['android', null, null],
        ],
      }
    )
  })

  it('is asked only where Apple says, or else in the regions set', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('ios', 'android'),
        fc.constantFrom(true, false, null, 'fails'),
        fc.constantFrom('US', 'FR', null),
        async (os, eligible, region) => {
          fresh()
          Platform.OS = os as 'ios'
          mockRegion = region
          const asked = jest.mocked(AgeRange.isEligibleForAgeFeaturesAsync)
          if (eligible === 'fails') asked.mockRejectedValue(new Error('not signed in'))
          else asked.mockResolvedValue(eligible as boolean | null)
          await storeSays(13, ['US'])
          const apple = os === 'ios' && typeof eligible === 'boolean'
          expect(AgeRange.requestAgeRangeAsync).toHaveBeenCalledTimes((apple ? eligible : region === 'US') ? 1 : 0)
        }
      ),
      {
        examples: [
          ['ios', false, 'US'],
          ['ios', 'fails', 'US'],
          ['ios', null, null],
          ['android', true, 'FR'],
        ],
      }
    )
  })

  it("is what Google's sharing and a parent allow", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('SHARED', 'NOT_SHARED', 'VERIFICATION_REQUIRED', null),
        fc.constantFrom('APPROVED', 'PENDING', 'DECLINED', null, 'fails'),
        async (status, parent) => {
          fresh()
          Platform.OS = 'android'
          jest
            .mocked(AgeRange.requestAgeSignalsAccessAsync)
            .mockResolvedValue(status as AgeRange.AgeSignalsStatus | null)
          const range = jest.mocked(AgeRange.requestAgeRangeAsync)
          if (parent === 'fails') range.mockRejectedValue(new Error('no Play Store'))
          else
            range.mockResolvedValue({
              lowerBound: 13,
              upperBound: 15,
              significantChangeStatus: parent as 'DECLINED' | null,
            })
          const shared = { DECLINED: 'withdrawn', fails: 'unknown' }[String(parent)] ?? 'old_enough'
          const expected = { VERIFICATION_REQUIRED: 'confirm_first', SHARED: shared }[String(status)] ?? 'unknown'
          expect(await storeSays(13, ['US'])).toBe(expected)
        }
      ),
      {
        examples: [
          ['VERIFICATION_REQUIRED', null],
          ['NOT_SHARED', null],
          ['SHARED', 'DECLINED'],
          ['SHARED', 'fails'],
        ],
      }
    )
  })

  it('stands for a day and one age, however often it is wanted, and is asked anew on a locked phone', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 2 * ASKED_AGAIN_AFTER_MS }),
        fc.constantFrom(13, 16),
        fc.boolean(),
        fc.boolean(),
        async (since, age, shares, lock) => {
          fresh()
          Platform.OS = 'ios'
          locked.current = lock
          const range = jest.mocked(AgeRange.requestAgeRangeAsync)
          if (!shares) range.mockRejectedValue(new Error('declined'))
          const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
          const first = await storeSays(13, [])
          now.mockReturnValue(1_800_000_000_000 + since)
          expect(await storeSays(age, [])).toBe(first)
          expect(first).toBe(shares ? 'old_enough' : 'unknown')
          expect(range).toHaveBeenCalledTimes(!lock && age === 13 && since < ASKED_AGAIN_AFTER_MS ? 1 : 2)
        }
      ),
      {
        examples: [
          [0, 13, true, false],
          [0, 13, false, false],
          [ASKED_AGAIN_AFTER_MS, 13, true, false],
          [0, 16, true, false],
          [0, 13, true, true],
        ],
      }
    )
  })
})

/** What the phone's store answers, as each of the library's answers comes to be. */
function storeAnswers(answer: string) {
  Platform.OS = 'android'
  jest
    .mocked(AgeRange.requestAgeSignalsAccessAsync)
    .mockResolvedValue(answer === 'confirm_first' ? 'VERIFICATION_REQUIRED' : 'SHARED')
  jest.mocked(AgeRange.requestAgeRangeAsync).mockResolvedValue({
    lowerBound: answer === 'too_young' ? 0 : 13,
    upperBound: answer === 'too_young' ? 12 : null,
    significantChangeStatus: answer === 'withdrawn' ? 'DECLINED' : null,
  })
}
const ANSWERS = ['old_enough', 'too_young', 'withdrawn', 'confirm_first'] as const
const LEADS: Record<string, unknown> = {
  too_young: '/too-young',
  withdrawn: { pathname: '/too-young', params: { why: 'withdrawn' } },
  confirm_first: '/confirm-age',
}

describe('somebody signed in', () => {
  it.each(ANSWERS)(
    'goes where their birth date and the store lead, and leaves this phone when shut out: %s',
    async (answer) => {
      await fc.assert(
        fc.asyncProperty(
          fc.constantFrom(undefined, 'now', '2027-01-15'),
          fc.boolean(),
          fc.constantFrom('on', 'off meanwhile', 'unreachable'),
          async (age_due, store_age_check, config) => {
            fresh()
            storeAnswers(answer)
            const sent = serving(config === 'unreachable' ? null : rules({ store_age_check: config === 'on' }))
            await Promise.all([meetAge({ age_due, store_age_check }), meetAge({ store_age_check })])
            const asked = store_age_check && config === 'on'
            const lead = asked && LEADS[answer]
            expect(navigation.replace.mock.calls).toEqual([
              ...(age_due === 'now' ? [['/age']] : []),
              ...(lead ? [[lead]] : []),
            ])
            const paths = sent().map(({ method, path }) => `${method} ${path}`)
            expect(paths).toEqual([
              ...(asked && answer === 'too_young' ? [`POST ${STORE}`] : []),
              ...(asked && ['too_young', 'withdrawn'].includes(answer) ? ['DELETE /v0/app/auth/session'] : []),
            ])
            // The server is told that much and nothing else.
            expect(sent().every(({ body }) => body === undefined)).toBe(true)
          }
        ),
        {
          examples: [
            ['now', true, 'on'],
            [undefined, true, 'off meanwhile'],
            [undefined, true, 'unreachable'],
            [undefined, false, 'on'],
          ],
        }
      )
    }
  )

  it('is signed out even when the pushes to this phone could not be stopped', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uuid(), fc.boolean(), async (device, aborted) => {
        fresh()
        storeAnswers('withdrawn')
        kept.set('push_device', device)
        const sent = allauth(({ path }) => {
          if (path.endsWith('/config')) return json(200, { data: { account: rules({ store_age_check: true }) } })
          if (aborted && path.includes(device)) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
          return json(200, {})
        })
        await meetAge({ store_age_check: true })
        // Forgotten while still signed in, which it needs.
        const deleted = sent.filter(({ method }) => method === 'DELETE').map(({ path }) => path)
        expect(deleted).toEqual([`/v0/notifications/devices/${device}/`, '/v0/app/auth/session'])
        expect(kept.has('push_device')).toBe(aborted)
      }),
      { examples: [['11111111-1111-4111-8111-111111111111', true]] }
    )
  })

  it('is sent to the question by any refusal for want of a birth date', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), async (owed) => {
        fresh()
        allauth(() => json(403, {}, owed ? { 'X-Age-Required': '1' } : {}))
        await signedInFetch('http://api.test-project.test/v0/groups/')
        expect(navigation.replace.mock.calls).toEqual(owed ? [['/age']] : [])
      })
    )
  })

  it('reads at home from when a birth date is needed, while that is ahead', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('now', '2027-01-15', undefined), async (age_due) => {
        fresh()
        allauth(({ path }) =>
          path.endsWith('/auth/session')
            ? json(200, { data: { user: { email: 'a@example.test', age_due } }, meta: { is_authenticated: true } })
            : json(503, {})
        )
        const view = await render(<Home />)
        await waitFor(() => expect(screen.getByText("You're logged in as a@example.test")).toBeTruthy())
        const link = screen.queryByTestId('home-age-link')
        expect(link !== null).toBe(age_due === '2027-01-15')
        if (link) await fireEvent.press(link)
        expect(navigation.push.mock.calls).toEqual(link ? [['/age']] : [])
        await view.unmount()
      })
    )
  })
})

describe('the question an account waits with', () => {
  it.each(['kept', 'deleted', 'no date', 'unreachable'])(
    'is sent once confirmed, and ends as the server says: %s',
    async (outcome) => {
      await fc.assert(
        fc.asyncProperty(iso, async (date) => {
          fresh()
          const sent = serving(null, () => {
            if (outcome === 'no date') return json(400, { birth_date: ['No.'] })
            if (outcome === 'unreachable') return json(503, {})
            return json(200, { account_kept: outcome === 'kept' })
          })
          const view = await render(<Age />)
          await fireEvent.press(screen.getByTestId('age-continue'))
          expect(screen.getByTestId('age-error').props.children).toBe('Enter your date of birth.')
          await enter(date)
          await fireEvent.press(screen.getByTestId('age-continue'))
          expect(screen.getByTestId('age-typed').props.children).toContain(spelledOut(date, 'en'))
          await fireEvent.press(screen.getByTestId('age-no'))
          await enter(date)
          await fireEvent.press(screen.getByTestId('age-continue'))
          expect(sent()).toEqual([])
          await fireEvent.press(screen.getByTestId('age-yes'))
          const lead = { kept: '/(authenticated)/home', deleted: '/too-young' }[outcome]
          if (lead) await waitFor(() => expect(navigation.replace.mock.calls).toEqual([[lead]]))
          else await waitFor(() => expect(screen.getByTestId('age-error')).toBeTruthy())
          expect(sent()[0]).toMatchObject({ method: 'POST', path: ANSWER, body: { birth_date: date } })
          expect(await wasTurnedAway()).toBe(outcome === 'deleted')
          await view.unmount()
        }),
        { numRuns: 3 }
      )
    }
  )

  it('may be left by signing out', async () => {
    fresh()
    const sent = serving(null)
    const view = await render(<Age />)
    await fireEvent.press(screen.getByTestId('age-sign-out'))
    await waitFor(() => expect(navigation.replace.mock.calls).toEqual([['/login']]))
    expect(sent().map(({ method }) => method)).toEqual(['DELETE'])
    await view.unmount()
  })
})

type Way = [string, () => React.ReactNode, string, string, string]
const PASSWORD: Way = ['signing up', Signup, 'signup-submit', 'signup-error', '/v0/app/auth/signup']
const WAYS = [PASSWORD]
{%- if cookiecutter.social_login != "excluded" %}
WAYS.push([
  'finishing what a provider began',
  CompleteSignup,
  'complete-signup-submit',
  'complete-signup-error',
  '/v0/app/auth/provider/signup',
])
{%- endif %}

describe.each(WAYS)('%s while an age is asked', (_, Screen, submit, failed, path) => {
  const refusing = (code: string, param = 'birth_date') => json(400, { errors: [{ code, param, message: 'No.' }] })

  it('sends the birth date once there is one, and ends when it is too young', async () => {
    await fc.assert(
      fc.asyncProperty(iso, fc.constantFrom('too_young', 'not_a_birth_date'), async (date, code) => {
        fresh()
        const sent = serving(rules(), () => refusing(code))
        const view = await render(<Screen />)
        await screen.findByTestId('birth-date')
        await fireEvent.press(screen.getByTestId(submit))
        expect(screen.getByTestId(failed).props.children).toBe('Enter your date of birth.')
        expect(sent()).toEqual([])
        await enter(date)
        await fireEvent.press(screen.getByTestId(submit))
        const young = code === 'too_young'
        await waitFor(() => expect(navigation.replace.mock.calls).toEqual(young ? [['/too-young']] : []))
        if (!young) await waitFor(() => expect(screen.getByTestId(failed).props.children).toBe('No.'))
        expect(sent()[0]).toMatchObject({ path, body: { birth_date: date, time_zone: expect.any(String) } })
        await view.unmount()

        // Another try on the same phone goes no further.
        navigation.replace.mockClear()
        const again = await render(<Screen />)
        await screen.findByTestId('birth-date')
        await waitFor(() => expect(navigation.replace.mock.calls).toEqual(young ? [['/too-young']] : []))
        await again.unmount()
      }),
      {
        numRuns: 4,
        examples: [
          ['2015-03-02', 'too_young'],
          ['1985-03-02', 'not_a_birth_date'],
        ],
      }
    )
  })

  it.each(ANSWERS)('sends nothing the store stops: %s', async (answer) => {
    fresh()
    storeAnswers(answer)
    const sent = serving(rules({ store_age_check: true }), () => refusing('taken', 'email'))
    const view = await render(<Screen />)
    await screen.findByTestId('birth-date')
    await enter('1985-03-12')
    await fireEvent.press(screen.getByTestId(submit))
    const lead = LEADS[answer]
    await waitFor(() =>
      expect([...navigation.replace.mock.calls, ...navigation.push.mock.calls]).toEqual(lead ? [[lead]] : [])
    )
    const posted = sent().filter(({ method }) => method === 'POST')
    expect(posted.map((each) => each.path)).toEqual(lead ? [] : [path])
    // What a provider said of them waits on the server until this session goes.
    expect(sent().some(({ method }) => method === 'DELETE')).toBe(answer === 'too_young')
    await view.unmount()
  })

  it('asks nothing until the server wants a birth date', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('birth_date', 'email'),
        fc.constantFrom(null, { minimum_age: 0 }),
        async (param, account) => {
          fresh()
          const sent = serving(account, () => refusing('required', param))
          const view = await render(<Screen />)
          await waitFor(() => expect(screen.getByTestId(submit)).toBeTruthy())
          expect(screen.queryByTestId('birth-date')).toBeNull()
          await fireEvent.press(screen.getByTestId(submit))
          await waitFor(() => expect(screen.getByTestId(failed).props.children).toBe('No.'))
          expect(screen.queryByTestId('birth-date') !== null).toBe(param === 'birth_date')
          expect(sent()[0].body).not.toHaveProperty('birth_date')
          await view.unmount()
        }
      ),
      {
        numRuns: 6,
        examples: [
          ['birth_date', null],
          ['email', { minimum_age: 0 }],
        ],
      }
    )
  })

  it('does nothing for a screen that is gone', async () => {
    fresh()
    await noteTurnedAway()
    serving(rules())
    const view = await render(<Screen />)
    await view.unmount()
    navigation.replace.mockClear()
    await act(async () => undefined)
    expect(navigation.push).not.toHaveBeenCalled()
  })
})

describe('the screens there is no way on from, and the one to Google Play', () => {
  it("say whether it was their age or a parent's doing", async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(undefined, 'withdrawn', 'else'), async (why) => {
        fresh()
        routeParams.current = { why }
        const view = await render(<TooYoung />)
        expect(screen.queryByTestId('permission-withdrawn') !== null).toBe(why === 'withdrawn')
        expect(screen.queryByTestId('too-young') !== null).toBe(why !== 'withdrawn')
        expect(screen.queryAllByRole('button')).toEqual([])
        await view.unmount()
      })
    )
  })

  it('opens Google Play, and comes back to where it was asked', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), async (hasBefore) => {
        fresh()
        const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
        navigation.canGoBack.mockReturnValue(hasBefore)
        const view = await render(<ConfirmAge />)
        await fireEvent.press(screen.getByTestId('confirm-age-open'))
        expect(open).toHaveBeenCalledWith('https://play.google.com/store')
        await fireEvent.press(screen.getByTestId('confirm-age-done'))
        expect(navigation.back.mock.calls).toHaveLength(hasBefore ? 1 : 0)
        expect(navigation.replace.mock.calls).toEqual(hasBefore ? [] : [['/']])
        navigation.canGoBack.mockReturnValue(false)
        await view.unmount()
      }),
      { examples: [[true], [false]] }
    )
  })
})

it("claims Apple's capability only for a build that may ask", () => {
  fc.assert(
    fc.property(fc.constantFrom('on', 'off', 'site'), (check) => {
      expect('entitlements' in storeAgeEntitlements(check)).toBe(check !== 'off')
    })
  )
})
