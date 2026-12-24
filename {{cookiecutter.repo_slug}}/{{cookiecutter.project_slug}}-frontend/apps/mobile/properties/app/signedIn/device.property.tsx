import ConnectDevice from '@/app/(authenticated)/profile/device'

import { json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
const said = (testID: string) => screen.queryByTestId(testID)?.props.children

const code = fc.stringMatching(/^[BCDFGHJKLMNPQRSTVWXZ]{8}$/)
const between = fc.constantFrom('', '-', ' ', '/', '..')
const REFUSALS = { 404: 'Gone.', 429: 'Too many requests. Try again in 9 seconds.', 503: undefined }
type Status = 204 | keyof typeof REFUSALS
const STATUSES: Status[] = [204, 404, 429, 503]
const refusal = (status: number) =>
  json(status, status === 404 ? { detail: 'Gone.' } : {}, status === 429 ? { 'Retry-After': '9' } : {})

describe('connecting a device', () => {
  it('finds the code however it is grouped, and sends exactly the answer given about it', async () => {
    await fc.assert(
      fc.asyncProperty(
        code,
        between,
        fc.constantFrom('', 'Does things.'),
        fc.constantFrom('allow', 'deny'),
        fc.constantFrom(...STATUSES),
        async (shown, gap, description, how, status) => {
          const calls = serve((call) => {
            if (call.path.endsWith('/delegatable-scopes/'))
              return json(200, [{ name: 'users:read', label: 'Read people' }])
            if (call.method === 'GET')
              return json(200, {
                user_code: shown,
                application_name: 'Tool',
                application_description: description,
                scopes: ['openid', 'users:read'],
              })
            return status === 204 ? new Response(null, { status }) : refusal(status)
          })
          const view = await render(<ConnectDevice />)
          await fireEvent.changeText(screen.getByTestId('device-code'), shown.slice(0, 4) + gap + shown.slice(4))
          await press('device-find')
          await waitFor(() => expect(said('device-consent-heading')).toBe('Let Tool in?'))
          expect(calls.some((call) => call.path === `/v0/device-authorizations/${shown}/`)).toBe(true)
          expect(said('device-consent-description')).toBe(description || undefined)
          expect(said('device-scope-users:read')).toBe('• Read people')
          expect(calls.every((call) => call.method === 'GET')).toBe(true)

          await press(`device-${how}`)
          expect(calls.filter((call) => call.method === 'POST').map((call) => call.path)).toEqual([
            `/v0/device-authorizations/${shown}/${how === 'allow' ? 'approve' : 'deny'}/`,
          ])
          if (status === 204)
            expect(said('device-answer')).toBe(
              how === 'allow'
                ? 'Done. Go back to your device: it is signed in.'
                : 'Turned away. The device was told no.'
            )
          else expect(said('device-error')).toBe(REFUSALS[status] ?? 'Could not answer the device. Start again on it.')
          await view.unmount()
        }
      ),
      {
        examples: STATUSES.flatMap((status) =>
          (['allow', 'deny'] as const).map((how): [string, string, string, 'allow' | 'deny', Status] => [
            'BCDFGHJK',
            '-',
            how === 'allow' ? 'Does things.' : '',
            how,
            status,
          ])
        ),
      }
    )
  })

  it('says why a code finds nothing, and looks nothing up without one', async () => {
    await fc.assert(
      fc.asyncProperty(code, fc.constantFrom(404 as const, 429 as const, 503 as const), async (shown, status) => {
        const calls = serve(() => refusal(status))
        const view = await render(<ConnectDevice />)
        await press('device-find')
        expect(calls).toEqual([])
        await fireEvent.changeText(screen.getByTestId('device-code'), shown)
        await press('device-find')
        await waitFor(() =>
          expect(said('device-error')).toBe(REFUSALS[status] ?? "That code couldn't be checked. Try again in a moment.")
        )
        await view.unmount()
      }),
      {
        examples: [
          ['BCDF', 404],
          ['BCDF', 429],
          ['BCDF', 503],
        ],
      }
    )
  })
})
