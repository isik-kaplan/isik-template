import ProfilePasskeys from '@/app/(authenticated)/profile/passkeys'
import { sayingYes } from '@/jest/sayingYes'
import i18n from '@/lib/i18n'

import { forgetNavigation, proving } from '../../support/navigation'
import {
  REFUSED,
  type RefusalDetails,
  type Refused,
  held,
  json,
  ok,
  refusal,
  refusalDetails,
  said,
  serve,
} from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Passkey } from 'react-native-passkey'

jest.mock('react-native-passkey', () => ({ Passkey: { isSupported: jest.fn(() => true), create: jest.fn() } }))
const sheet = Passkey.create as jest.Mock

const AUTHENTICATORS = '/v0/app/account/authenticators'
const WEBAUTHN = '/v0/app/account/authenticators/webauthn'
const CODES = '/v0/app/account/authenticators/recovery-codes'
// Read as adding starts: whether a new passkey is made able to sign in alone.
const CONFIG = '/v0/app/config'
const SIGNS_IN = () => ok({ account: {}, mfa: { supported_types: ['webauthn'], passkey_login_enabled: true } })
const STALE = () =>
  json(
    401,
    { status: 401, data: { flows: [{ id: 'reauthenticate' }] }, meta: { is_authenticated: true } },
    { 'X-Reauthentication-Required': '1' }
  )

// Midday UTC, so the day is the same in every time zone.
const day = fc.integer({ min: 0, max: 20000 }).map((days) => days * 86400 + 43200)
// allauth may leave the name out.
const passkey = fc.record(
  {
    type: fc.constant('webauthn' as const),
    id: fc.integer({ min: 1, max: 99999 }),
    name: fc.stringMatching(/^[A-Za-z][A-Za-z ]{0,19}$/),
    created_at: day,
  },
  { requiredKeys: ['type', 'id', 'created_at'] }
)
const others = fc.uniqueArray(fc.constantFrom('totp', 'recovery_codes'), { maxLength: 2 })
const listed = fc.tuple(fc.uniqueArray(passkey, { selector: (row) => row.id, maxLength: 4 }), others)
type Row = { type: string; id?: number; name?: string; created_at: number }
const rows = ([keys, types]: [Row[], string[]]): Row[] => [
  ...types.map((type) => ({ type, created_at: 43200 })),
  ...keys,
]

function shown(keys: Row[]) {
  expect(screen.queryAllByTestId(/^passkey-\d+$/)).toHaveLength(keys.length)
  for (const key of keys) {
    expect(screen.getByTestId(`passkey-${key.id}-name`).props.children).toBe(key.name ?? '')
    expect(screen.getByTestId(`passkey-${key.id}-added`).props.children).toBe(
      i18n.t('profilePasskeysAddedOn', { date: new Date(key.created_at * 1000).toLocaleDateString() })
    )
  }
  expect(Boolean(screen.queryByTestId('profile-passkeys-none'))).toBe(keys.length === 0)
}

type Answer = 'added' | 'added first' | 'stale' | Refused
type Picked = 'credential' | 'cancelled' | 'failed'

beforeEach(sayingYes)

describe('the passkeys screen', () => {
  it('lists the passkeys alone, each by name and the day it was added', async () => {
    await fc.assert(
      fc.asyncProperty(listed, fc.boolean(), async (drawn, answered) => {
        serve(() => (answered ? ok(rows(drawn)) : json(503, {})))
        const view = await render(<ProfilePasskeys />)
        await waitFor(() => shown(answered ? drawn[0] : []))
        await view.unmount()
      }),
      {
        examples: [
          [[[{ type: 'webauthn', id: 1, created_at: 43200 }], []], true],
          [[[], []], false],
        ],
      }
    )
  })

  it('adds the passkey the sheet makes for fresh options, shows a first factor its codes, and says why not', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9_-]{16,43}$/),
        fc.constantFrom<Picked>('credential', 'cancelled', 'failed'),
        fc.constantFrom<'given' | 'stale' | Refused>('given', 'stale', ...REFUSED),
        fc.constantFrom<Answer>('added', 'added first', 'stale', ...REFUSED),
        listed,
        fc.array(fc.stringMatching(/^[a-z0-9]{8}$/), { minLength: 1, maxLength: 10 }),
        refusalDetails,
        async (nonce, picked, options, answer, after, codes, details) => {
          forgetNavigation()
          sheet.mockReset()
          const credential = { id: nonce, type: 'public-key' }
          if (picked === 'credential') sheet.mockResolvedValue(credential)
          else if (picked === 'cancelled') sheet.mockRejectedValue({ error: 'UserCancelled', message: 'no' })
          else sheet.mockRejectedValue({ error: 'NotSupported', message: 'no' })
          let added = false
          const calls = serve(({ method, path }) => {
            if (path === CONFIG) return SIGNS_IN()
            if (path === AUTHENTICATORS) return ok(added ? rows(after) : [])
            if (path === CODES) return ok({ unused_codes: codes })
            if (method === 'GET') {
              if (options === 'given') return ok({ creation_options: { publicKey: { challenge: nonce } } })
              return options === 'stale' ? STALE() : refusal(options, details)
            }
            if (answer === 'stale') return STALE()
            if (answer !== 'added' && answer !== 'added first') return refusal(answer, details)
            added = true
            return ok({ type: 'webauthn', id: 1 }, { recovery_codes_generated: answer === 'added first' })
          })
          const view = await render(<ProfilePasskeys />)
          await waitFor(() => shown([]))
          await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
          await waitFor(() =>
            expect(screen.getByTestId('profile-passkeys-add').props.accessibilityState.disabled).toBe(false)
          )

          const error = () => screen.queryByTestId('profile-passkeys-error')?.props.children
          const posts = calls.filter(({ method }) => method === 'POST')
          const stale = options === 'stale' || (options === 'given' && picked === 'credential' && answer === 'stale')
          expect(proving.asked).toHaveBeenCalledTimes(stale ? 1 : 0)
          if (options !== 'given') {
            expect(sheet).not.toHaveBeenCalled()
            expect(error()).toBe(options === 'stale' ? undefined : said(options, details, 'profilePasskeysAddError'))
          } else if (picked !== 'credential') {
            expect(sheet).toHaveBeenCalledWith({ challenge: nonce })
            expect(posts).toEqual([])
            expect(error()).toBe(picked === 'cancelled' ? undefined : i18n.t('profilePasskeysAddError'))
          } else {
            expect(posts).toEqual([expect.objectContaining({ path: WEBAUTHN, body: { credential } })])
            if (answer === 'added' || answer === 'added first') {
              await waitFor(() => shown(after[0]))
              expect(screen.queryByTestId('profile-passkeys-codes')?.props.children).toBe(
                answer === 'added first' ? codes.join('\n') : undefined
              )
              expect(error()).toBeUndefined()
            } else {
              shown([])
              expect(error()).toBe(answer === 'stale' ? undefined : said(answer, details, 'profilePasskeysAddError'))
            }
          }
          await view.unmount()
        }
      ),
      {
        examples: [
          ...(['stale', ...REFUSED] as const).map((options) => ['credential', options, 'added'] as const),
          ...(['cancelled', 'failed'] as const).map((picked) => [picked, 'given', 'added'] as const),
          ...(['added', 'added first', 'stale', ...REFUSED] as const).map(
            (answer) => ['credential', 'given', answer] as const
          ),
        ].map(
          ([picked, options, answer]): [
            string,
            Picked,
            'given' | 'stale' | Refused,
            Answer,
            [Row[], string[]],
            string[],
            RefusalDetails,
          ] => [
            'aaaaaaaaaaaaaaaa',
            picked,
            options,
            answer,
            [[{ type: 'webauthn', id: 1, name: 'Phone', created_at: 43200 }], []],
            ['aaaa1111'],
            { message: 'No.', code: 'no', retryAfter: 3 },
          ]
        ),
      }
    )
  })

  it('asks for a passkey that can sign in alone exactly when the backend lets one', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(true, false, undefined, 'unreadable'), async (enabled) => {
        forgetNavigation()
        sheet.mockReset().mockRejectedValue({ error: 'UserCancelled', message: 'no' })
        const calls = serve(({ method, path }) => {
          if (path === CONFIG) {
            if (enabled === 'unreadable') return json(503, {})
            return ok({ account: {}, mfa: { supported_types: ['webauthn'], passkey_login_enabled: enabled } })
          }
          if (path === AUTHENTICATORS) return ok([])
          return method === 'GET' ? ok({ creation_options: { publicKey: { challenge: 'c' } } }) : ok({})
        })
        const view = await render(<ProfilePasskeys />)
        await waitFor(() => shown([]))
        await fireEvent.press(screen.getByTestId('profile-passkeys-add'))
        await waitFor(() => expect(sheet).toHaveBeenCalled())
        const asked = calls.filter(({ method, path }) => method === 'GET' && path === WEBAUTHN)
        expect(asked.map(({ search }) => search)).toEqual([enabled === true ? '?passwordless=' : ''])
        await view.unmount()
      }),
      { examples: [[true], [false], [undefined], ['unreadable']] }
    )
  })

  it('removes the passkey pressed by its id, and keeps it with the reason when it cannot', async () => {
    await fc.assert(
      fc.asyncProperty(
        listed.filter(([keys]) => keys.length > 0),
        fc.nat(),
        fc.constantFrom<'removed' | 'stale' | Refused>('removed', 'stale', ...REFUSED),
        refusalDetails,
        async (before, index, answer, details) => {
          forgetNavigation()
          const target = before[0][index % before[0].length] as Row
          let removed = false
          const calls = serve(({ method }) => {
            if (method === 'GET')
              return ok(removed ? rows([before[0].filter((key) => key !== target), before[1]]) : rows(before))
            if (answer === 'stale') return STALE()
            if (answer !== 'removed') return refusal(answer, details)
            removed = true
            return ok({})
          })
          const view = await render(<ProfilePasskeys />)
          await waitFor(() => shown(before[0]))
          await fireEvent.press(screen.getByTestId(`passkey-${target.id}-remove`))
          await waitFor(() => expect(calls.some(({ method }) => method === 'DELETE')).toBe(true))
          expect(calls.find(({ method }) => method === 'DELETE')).toMatchObject({
            path: WEBAUTHN,
            body: { authenticators: [target.id] },
          })
          if (answer === 'removed') {
            await waitFor(() => shown(before[0].filter((key) => key !== target)))
          } else {
            await waitFor(() =>
              expect(screen.queryByTestId('profile-passkeys-error')?.props.children).toBe(
                answer === 'stale' ? undefined : said(answer, details, 'profilePasskeysRemoveError')
              )
            )
            shown(before[0])
          }
          expect(proving.asked).toHaveBeenCalledTimes(answer === 'stale' ? 1 : 0)
          await view.unmount()
        }
      )
    )
  })

  it('heeds nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('list', 'options', 'sheet', 'failed sheet', 'adding', 'codes', 'removing'),
        async (late) => {
          forgetNavigation()
          const answer = held<Response>()
          const picking = held<boolean>()
          sheet.mockReset().mockImplementation(async () => {
            const fine = late === 'sheet' || late === 'failed sheet' ? await picking.promise : true
            if (!fine) throw new Error('no')
            return { id: 'k' }
          })
          const key = { type: 'webauthn', id: 3, name: 'Phone', created_at: 43200 }
          const calls = serve(({ method, path }) => {
            if (path === CONFIG) return SIGNS_IN()
            if (path === AUTHENTICATORS) return late === 'list' ? answer.promise : ok([key])
            if (path === CODES) return late === 'codes' ? answer.promise : ok({ unused_codes: ['a'] })
            if (method === 'GET')
              return late === 'options' ? answer.promise : ok({ creation_options: { publicKey: { challenge: 'c' } } })
            if (method === 'DELETE') return answer.promise
            return late === 'adding'
              ? answer.promise
              : ok({ type: 'webauthn', id: 4 }, { recovery_codes_generated: true })
          })
          const view = await render(<ProfilePasskeys />)
          if (late !== 'list') {
            await waitFor(() => expect(screen.getByTestId('passkey-3-remove')).toBeTruthy())
            // Not awaited: fireEvent's act() would wait on what is held, and keep waitFor from looking meanwhile.
            fireEvent.press(screen.getByTestId(late === 'removing' ? 'passkey-3-remove' : 'profile-passkeys-add'))
          }
          const asked =
            // Adding reads the config first.
            { list: 1, options: 3, sheet: 3, 'failed sheet': 3, adding: 4, codes: 5, removing: 2 }[late] ?? 0
          for (let turn = 0; turn < 50 && calls.length < asked; turn++) await new Promise((s) => setTimeout(s, 10))
          expect(calls.length).toBe(asked)
          await new Promise((settle) => setTimeout(settle, 0))
          await view.unmount()
          await new Promise((settle) => setTimeout(settle, 0))
          const done = {
            list: ok([key]),
            options: ok({ creation_options: { publicKey: { challenge: 'c' } } }),
            adding: ok({ type: 'webauthn', id: 4 }, { recovery_codes_generated: true }),
            codes: ok({ unused_codes: ['a'] }),
            removing: ok({}),
          }[late as 'list']
          answer.release(done ?? ok({}))
          picking.release(late === 'sheet')
          await new Promise((settle) => setTimeout(settle, 10))
          // Nothing further is asked: no reread, no sheet, no adding.
          expect(calls.length).toBe(asked)
          if (late === 'options') expect(sheet).not.toHaveBeenCalled()
        }
      ),
      // Every moment it can leave at, whatever the draws.
      { examples: [['list'], ['options'], ['sheet'], ['failed sheet'], ['adding'], ['codes'], ['removing']] }
    )
  })
})
