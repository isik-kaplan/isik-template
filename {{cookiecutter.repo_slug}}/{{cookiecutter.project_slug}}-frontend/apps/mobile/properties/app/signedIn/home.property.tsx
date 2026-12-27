import Home from '@/app/(authenticated)/home'
import i18n from '@/lib/i18n'
import { formatDay } from '@/lib/secondFactor'

import { forgetNavigation, navigation } from '../../support/navigation'
import { SECOND_FACTOR_EXAMPLES, email, held, json, ok, secondFactor, serve } from '../../support/signedIn/server'
import { kept } from '../../support/store'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const DEVICE = '/v0/notifications/devices/'

describe('the home screen', () => {
  it('greets the account by its email when the session names one, and plainly otherwise', async () => {
    await fc.assert(
      fc.asyncProperty(fc.option(email, { nil: undefined }), async (address) => {
        serve(() => (address ? ok({ user: { email: address } }) : json(401, { status: 401, meta: {} })))
        const view = await render(<Home />)
        const greeting = address ? `You're logged in as ${address}` : "You're logged in"
        await waitFor(() => expect(screen.getByTestId('home-heading').props.children).toBe(greeting))
        await view.unmount()
      })
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(email, async (address) => {
        // A response per call: the screen asks for the session and users/me, and a body reads once.
        const answer = held<string>()
        serve(() => answer.promise.then((heard) => ok({ user: { email: heard } })))
        const view = await render(<Home />)
        await view.unmount()
        answer.release(address)
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('home-heading')).toBeNull()
      })
    )
  })

  it('says mail comes back exactly while it does, until trying again was heard', async () => {
    const heard = fc.constantFrom<204 | 500 | 'unreachable' | 'aborted'>(204, 500, 'unreachable', 'aborted')
    await fc.assert(
      fc.asyncProperty(fc.boolean(), heard, async (refused, status) => {
        forgetNavigation()
        serve(({ method }) => {
          if (method === 'DELETE') {
            if (status === 'unreachable') throw new TypeError('Network request failed')
            if (status === 'aborted') throw Object.assign(new Error('aborted'), { name: 'AbortError' })
            return new Response(status === 204 ? null : '{}', { status })
          }
          return ok({ user: { email: 'a@b.cd', email_refused: refused } })
        })
        const view = await render(<Home />)
        await waitFor(() => expect(screen.getByTestId('home-heading').props.children).toContain('a@b.cd'))
        expect(screen.queryByTestId('home-email-notice') !== null).toBe(refused)
        if (refused) {
          await fireEvent.press(screen.getByTestId('home-email-change'))
          expect(navigation.push.mock.calls).toEqual([['/profile/emails']])
          await fireEvent.press(screen.getByTestId('home-email-again'))
          if (status === 204) await waitFor(() => expect(screen.queryByTestId('home-email-notice')).toBeNull())
          else await waitFor(() => expect(screen.getByTestId('home-email-error')).toBeTruthy())
        }
        await view.unmount()
      }),
      {
        examples: [
          [true, 204],
          [true, 500],
          [true, 'unreachable'],
          [true, 'aborted'],
          [false, 204],
        ],
      }
    )
  })

  it('opens the profile and the notifications from their buttons, in any order', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.constantFrom('profile', 'notifications'), { maxLength: 4 }), async (pressed) => {
        forgetNavigation()
        serve(() => json(401, { status: 401, meta: {} }))
        const view = await render(<Home />)
        for (const page of pressed) await fireEvent.press(screen.getByTestId(`${page}-link`))
        expect(navigation.push.mock.calls).toEqual(pressed.map((page) => [`/${page}`]))
        await view.unmount()
      })
    )
  })

  it('signs out to the login whatever became of forgetting this phone, and keeps it only when the server was not reached', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('no phone kept', 'forgotten', 'already gone', 'unreachable', 'aborted'),
        fc.uuid(),
        async (device, id) => {
          forgetNavigation()
          kept.clear()
          kept.set('session_token', 'a-token')
          if (device !== 'no phone kept') kept.set('push_device', id)
          const calls = serve(({ method, path }) => {
            if (path === `${DEVICE}${id}/`) {
              if (device === 'unreachable') throw new TypeError('Network request failed')
              if (device === 'aborted') throw Object.assign(new Error('aborted'), { name: 'AbortError' })
              return device === 'forgotten' ? new Response(null, { status: 204 }) : json(404, {})
            }
            if (method === 'DELETE') return json(401, { status: 401, meta: { is_authenticated: false } })
            return ok({ user: { email: 'a@b.cd' } })
          })
          const view = await render(<Home />)
          await fireEvent.press(screen.getByTestId('logout-button'))
          await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith('/login'))
          const asked = calls.filter((call) => call.path.startsWith(DEVICE))
          expect(asked.map((call) => call.method)).toEqual(device === 'no phone kept' ? [] : ['DELETE'])
          expect(kept.has('push_device')).toBe(device === 'unreachable' || device === 'aborted')
          expect(kept.has('session_token')).toBe(false)
          expect(calls.at(-1)).toMatchObject({ method: 'DELETE', path: '/v0/app/auth/session' })
          await view.unmount()
        }
      ),
      // Each of them, whatever the seed draws.
      {
        examples: (['no phone kept', 'forgotten', 'already gone', 'unreachable', 'aborted'] as const).map(
          (device): [typeof device, string] => [device, '7f3c1c1e-6d0b-4c56-9a53-0d9f0a1b2c3d']
        ),
      }
    )
  })

  it('sends them to set up a second factor exactly when one is required now and missing, and warns while it is ahead', async () => {
    await fc.assert(
      fc.asyncProperty(secondFactor, async (drawn) => {
        forgetNavigation()
        const calls = serve(({ path }) =>
          path === '/v0/users/me/' ? json(200, { id: 1, second_factor: drawn }) : ok({ user: { email: 'a@b.cd' } })
        )
        const view = await render(<Home />)
        await waitFor(() => expect(calls.map((call) => call.path)).toContain('/v0/users/me/'))
        await act(() => new Promise((settle) => setTimeout(settle, 0)))
        const missing = drawn.required && !drawn.has
        expect(navigation.replace.mock.calls).toEqual(missing && !drawn.required_from ? [['/profile/two-factor']] : [])
        const from = missing ? drawn.required_from : null
        expect(screen.queryByTestId('home-two-factor-notice')?.props.children ?? null).toBe(
          from && i18n.t('homeTwoFactorNotice', { date: formatDay(from, 'en') })
        )
        if (from) {
          await fireEvent.press(screen.getByTestId('home-two-factor-link'))
          expect(navigation.push.mock.calls).toEqual([['/profile/two-factor']])
        }
        await view.unmount()
      }),
      { examples: SECOND_FACTOR_EXAMPLES.map((drawn) => [drawn]) }
    )
  })
})
