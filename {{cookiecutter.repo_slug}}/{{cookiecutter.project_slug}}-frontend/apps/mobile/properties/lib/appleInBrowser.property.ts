import { redirectSystemPath } from '@/app/+native-intent'
import { signInWithApple } from '@/lib/nativeSignIn'

import { json, ok, serve } from '../support/signedIn/server'
import fc from 'fast-check'
import { createHash } from 'node:crypto'
import { AppState, Linking, Platform } from 'react-native'

const mockUUID = jest.fn()
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  randomUUID: () => mockUUID(),
  digestStringAsync: async (_: string, text: string) =>
    jest.requireActual('node:crypto').createHash('sha256').update(text).digest('base64'),
}))

const HOME = '{{ cookiecutter.project_slug }}://apple?'
const TOKEN = '/v0/app/auth/provider/apple/token'
const ENDINGS = [
  'collected',
  'not collected',
  'cancelled',
  'failed',
  'came back',
  'another link',
  'no browser',
] as const
const digest = fc.stringMatching(/^[A-Za-z0-9_-]{43}$/)

const originalOS = Platform.OS
afterAll(() => {
  Platform.OS = originalOS
})

describe("asking Apple in Android's browser", () => {
  it('collects a token only for the answer to its own asking, and never leaves its secret in a link', async () => {
    await fc.assert(
      fc.asyncProperty(fc.uuid(), digest, fc.constantFrom(...ENDINGS), async (uuid, code, ending) => {
        Platform.OS = 'android'
        mockUUID.mockReturnValue(uuid)
        const secret = uuid + uuid
        const state = createHash('sha256').update(secret).digest('base64url')
        let listening = 0
        let link: (event: { url: string }) => void = () => undefined
        let appState: (now: string) => void = () => undefined
        const remove = () => (listening -= 1)
        jest.spyOn(Linking, 'addEventListener').mockImplementation(((_: string, listener: typeof link) => {
          listening += 1
          link = listener
          return { remove }
        }) as never)
        jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: typeof appState) => {
          listening += 1
          appState = listener
          return { remove }
        }) as never)
        const opened: string[] = []
        jest.spyOn(Linking, 'openURL').mockImplementation((async (url: string) => {
          opened.push(url)
          if (ending === 'no browser') throw new Error('no browser')
          appState('background')
          if (ending === 'collected' || ending === 'not collected') link({ url: `${HOME}state=${state}&code=${code}` })
          if (ending === 'cancelled' || ending === 'failed') link({ url: `${HOME}state=${state}&error=${ending}` })
          if (ending === 'another link') link({ url: `${HOME}state=${code}&code=${code}` })
          appState('active')
        }) as never)
        const calls = serve(() => (ending === 'collected' ? ok({ id_token: 'the-token' }) : json(404, { status: 404 })))

        const given = await signInWithApple().catch((error: Error) => error.message)

        expect(given).toEqual(
          {
            collected: { provider: 'apple', token: { id_token: 'the-token' } },
            'not collected': 'Apple gave no sign-in',
            cancelled: null,
            failed: 'Apple gave no sign-in',
            'came back': null,
            'another link': null,
            'no browser': 'no browser',
          }[ending]
        )
        const origin = process.env.EXPO_PUBLIC_AUTH_ORIGIN
        expect(opened).toEqual([`${origin}/v0/app/auth/provider/apple/authorize?state=${state}`])
        expect(opened[0]).not.toContain(uuid)
        expect(calls.map(({ method, path, body }) => ({ method, path, body }))).toEqual(
          ending === 'collected' || ending === 'not collected'
            ? [{ method: 'POST', path: TOKEN, body: { secret, code } }]
            : []
        )
        expect(listening).toBe(0)
      }),
      {
        examples: ENDINGS.map(
          (ending) =>
            ['00000000-0000-1000-8000-000000000000', 'c'.repeat(43), ending] as [
              string,
              string,
              (typeof ENDINGS)[number],
            ]
        ),
      }
    )
  })

  it("keeps Apple's answer from opening a screen, and touches no other link", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(HOME, '{{ cookiecutter.project_slug }}://login?', 'https://example.test/?'),
        digest,
        fc.boolean(),
        (to, state, initial) => {
          const path = `${to}state=${state}`
          const taken = initial ? '/' : null
          expect(redirectSystemPath({ path, initial })).toBe(to === HOME ? taken : path)
        }
      ),
      {
        examples: [
          [HOME, 's'.repeat(43), true],
          [HOME, 's'.repeat(43), false],
          ['https://example.test/?', 's'.repeat(43), true],
        ],
      }
    )
  })
})
