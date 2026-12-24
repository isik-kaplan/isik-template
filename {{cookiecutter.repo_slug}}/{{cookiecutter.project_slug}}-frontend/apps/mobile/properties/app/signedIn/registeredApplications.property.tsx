import RegisteredApplication from '@/app/(authenticated)/profile/registered/[id]'
import RegisteredApplications from '@/app/(authenticated)/profile/registered/index'
import RegisterApplication from '@/app/(authenticated)/profile/registered/new'
import { takeDraft } from '@/lib/drafts'

import { forgetNavigation, navigation, routeParams } from '../../support/navigation'
import { type Drawn, held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const DEVICE = 'urn:ietf:params:oauth:grant-type:device_code'
const SCOPES = [
  { name: 'features:read', label: 'Read features' },
  { name: 'users:read', label: 'Read people' },
]
const names = SCOPES.map((scope) => scope.name)
const PROVE = { 'X-Reauthentication-Required': '1' }

const word = fc.stringMatching(/^[A-Z][a-z]{1,8}$/)
const uris = fc.uniqueArray(fc.stringMatching(/^https:\/\/[a-z]{1,8}\.test\/[a-z]{1,5}$/), {
  minLength: 1,
  maxLength: 3,
})
const application = fc.record({
  id: fc.constant(7),
  name: word,
  description: fc.option(word, { nil: undefined }),
  client_id: fc.stringMatching(/^[a-z0-9]{8}$/),
  client_type: fc.constantFrom('confidential', 'public'),
  authorization_grant_type: fc.constantFrom('authorization-code', DEVICE, undefined),
  redirect_uris: fc.option(uris, { nil: undefined }),
  approval: fc.constantFrom('pending', 'approved', 'withdrawn', 'disabled'),
  requested_scopes: fc.option(fc.subarray(names), { nil: undefined }),
  approved_scopes: fc.subarray(names),
})
type Application = Drawn<typeof application>
const FULL: Application = {
  id: 7,
  name: 'Reader',
  description: 'Reads',
  client_id: 'theclien',
  client_type: 'confidential',
  authorization_grant_type: 'authorization-code',
  redirect_uris: ['https://a.test/back'],
  approval: 'approved',
  requested_scopes: ['users:read'],
  approved_scopes: [],
}
const BARE: Application = {
  ...FULL,
  description: undefined,
  authorization_grant_type: undefined,
  redirect_uris: undefined,
  approval: 'disabled',
  requested_scopes: undefined,
}
const OF_A_DEVICE: Application = { ...FULL, client_type: 'public', authorization_grant_type: DEVICE, redirect_uris: [] }

const scopesAnswer = (path: string) => (path.endsWith('/delegatable-scopes/') ? json(200, SCOPES) : undefined)
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
const type = (testID: string, text: string) => fireEvent.changeText(screen.getByTestId(testID), text)
const said = (testID: string) => screen.queryByTestId(testID)?.props.children

describe('the registered applications', () => {
  it('lists every one, or says there is none or why it cannot', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(application, { maxLength: 3 }),
        fc.constantFrom(200, 403, 503),
        async (drawn, status) => {
          forgetNavigation()
          const listed = drawn.map((each, at) => ({ ...each, id: at + 1 }))
          serve(() => json(status, { 200: { results: listed }, 403: { detail: 'Not here.' }, 503: {} }[status]))
          const view = await render(<RegisteredApplications />)
          if (status === 200) {
            await waitFor(() => expect(screen.getByTestId('register-application-link')).toBeTruthy())
            expect(Boolean(screen.queryByTestId('registered-applications-empty'))).toBe(listed.length === 0)
            for (const { id } of listed) {
              await press(`registered-application-${id}`)
              expect(navigation.push).toHaveBeenLastCalledWith(`/profile/registered/${id}`)
            }
            await press('register-application-link')
            expect(navigation.push).toHaveBeenLastCalledWith('/profile/registered/new')
          } else {
            await waitFor(() =>
              expect(said('registered-applications-error')).toBe(
                status === 403 ? 'Not here.' : "Your apps couldn't be loaded. Try again in a moment."
              )
            )
          }
          await view.unmount()
        }
      ),
      {
        examples: [
          [[FULL], 200],
          [[], 200],
          [[], 403],
          [[], 503],
        ],
      }
    )
  })
})

describe('registering an application', () => {
  type Outcome = 'secret' | 'no secret' | 'refused' | 'prove' | 'left'
  const OUTCOMES: Outcome[] = ['secret', 'no secret', 'refused', 'prove', 'left']

  it('sends what was typed, a device as public and sent back nowhere, and keeps it for after a proof', async () => {
    await fc.assert(
      fc.asyncProperty(
        word,
        uris,
        fc.subarray(names),
        fc.boolean(),
        fc.boolean(),
        fc.constantFrom(...OUTCOMES),
        async (name, returns, scopes, device, isPublic, outcome) => {
          forgetNavigation()
          takeDraft('register-application')
          const answer = held<Response>()
          const made = json(201, { id: 7, client_id: 'c', client_secret: outcome === 'secret' ? 'hush' : null })
          const calls = serve(
            (call) =>
              scopesAnswer(call.path) ??
              {
                refused: json(400, { name: ['Taken.'] }),
                prove: json(403, { detail: 'Prove it.' }, PROVE),
                left: answer.promise,
                secret: made,
                'no secret': made,
              }[outcome]
          )
          let view = await render(<RegisterApplication />)
          await waitFor(() => expect(screen.getByTestId(`application-scope-${names[0]}`)).toBeTruthy())
          await press('register-application-submit')
          expect(said('register-application-error')).toBe('Give the app a name.')
          await type('application-name', name)
          await press('register-application-submit')
          expect(said('register-application-error')).toBe('Add at least one redirect URI.')
          await type('application-description', name)
          await type('application-redirect-uris', returns.join('\n\n'))
          for (const scope of scopes) await press(`application-scope-${scope}`)
          await press('application-type-confidential')
          if (isPublic) await press('application-type-public')
          await press('application-grant-redirect')
          if (device) await press('application-grant-device')

          const sent = () => calls.filter((call) => call.method === 'POST')
          if (outcome === 'left') press('register-application-submit')
          else await press('register-application-submit')
          await waitFor(() => expect(sent().length).toBe(1))
          expect(sent()[0].body).toEqual({
            name,
            description: name,
            authorization_grant_type: device ? DEVICE : 'authorization-code',
            client_type: device || isPublic ? 'public' : 'confidential',
            redirect_uris: device ? [] : returns,
            requested_scopes: scopes,
          })
          if (outcome === 'secret') {
            expect(said('issued-secret-value')).toBe('hush')
            await press('application-secret-copied')
          }
          if (outcome === 'refused') expect(said('register-application-error')).toBe('Taken.')
          await view.unmount()
          answer.release(made)
          await new Promise((settle) => setTimeout(settle, 0))
          expect(navigation.replace.mock.calls).toEqual(
            outcome === 'secret' || outcome === 'no secret' ? [['/profile/registered/7']] : []
          )
          view = await render(<RegisterApplication />)
          expect(screen.getByTestId('application-name').props.value).toBe(outcome === 'prove' ? name : '')
          await view.unmount()
        }
      ),
      {
        examples: OUTCOMES.flatMap((outcome) =>
          [true, false].map((device): [string, string[], string[], boolean, boolean, Outcome] => [
            'Reader',
            ['https://a.test/back'],
            names,
            device,
            !device,
            outcome,
          ])
        ),
      }
    )
  })

  it('asks for nothing beyond signing in when the scopes cannot be read', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(403, 503), async (status) => {
        serve(() => json(status, {}))
        const view = await render(<RegisterApplication />)
        expect(screen.queryByTestId(/^application-scope-/)).toBeNull()
        await view.unmount()
      })
    )
  })
})

describe('a registered application', () => {
  type Act = 'save' | 'rotate' | 'disable' | 'restore' | 'delete'
  const ACTS: Act[] = ['save', 'rotate', 'disable', 'restore', 'delete']
  const ROUTES: Record<Act, string> = {
    save: 'PATCH /v0/oauth-applications/7/',
    rotate: 'POST /v0/oauth-applications/7/rotate-secret/',
    disable: 'POST /v0/oauth-applications/7/disable/',
    restore: 'POST /v0/oauth-applications/7/restore/',
    delete: 'DELETE /v0/oauth-applications/7/',
  }
  const FAILURES: Record<Act, string> = {
    save: 'Could not save the app.',
    rotate: 'Could not make a new secret.',
    disable: 'Could not switch the app off.',
    restore: 'Could not switch the app back on.',
    delete: 'Could not delete the app.',
  }
  const STATUSES = [200, 412, 403, 503] as const

  it('says what it is and offers only what its standing allows', async () => {
    await fc.assert(
      fc.asyncProperty(application, fc.boolean(), async (drawn, described) => {
        forgetNavigation()
        routeParams.current = { id: '7' }
        serve((call) =>
          call.path.endsWith('/delegatable-scopes/')
            ? json(described ? 200 : 503, described ? SCOPES : {})
            : json(200, drawn, { ETag: '"v1"' })
        )
        const view = await render(<RegisteredApplication />)
        await waitFor(() => expect(said('registered-application-heading')).toBe(drawn.name))
        const waiting = (drawn.requested_scopes ?? []).some((scope) => !drawn.approved_scopes.includes(scope))
        const offered = {
          'registered-application-waiting': waiting,
          'application-redirect-uris': drawn.authorization_grant_type !== DEVICE,
          'application-rotate': drawn.client_type === 'confidential',
          'application-disable': drawn.approval === 'approved',
          'application-restore': drawn.approval === 'disabled',
          'application-delete': drawn.approval === 'disabled',
        }
        for (const [testID, shown] of Object.entries(offered))
          expect([testID, Boolean(screen.queryByTestId(testID))]).toEqual([testID, shown])
        await view.unmount()
      }),
      {
        examples: [
          [FULL, true],
          [BARE, false],
          [OF_A_DEVICE, true],
        ],
      }
    )
  })

  it('does each act once under a key, against the version shown, and says how it went', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...ACTS),
        fc.constantFrom(...STATUSES),
        fc.boolean(),
        word,
        async (act, status, versioned, name) => {
          forgetNavigation()
          takeDraft('application-7')
          routeParams.current = { id: '7' }
          const approval = act === 'disable' ? 'approved' : 'disabled'
          const calls = serve((call) => {
            if (call.method === 'GET')
              return scopesAnswer(call.path) ?? json(200, { ...FULL, approval }, versioned ? { ETag: '"v1"' } : {})
            if (status === 200) return json(200, act === 'rotate' ? { client_secret: 'hush' } : FULL)
            return json(status, {}, status === 403 ? PROVE : {})
          })
          let view = await render(<RegisteredApplication />)
          await waitFor(() => expect(screen.getByTestId('registered-application')).toBeTruthy())
          if (act === 'save') {
            for (const field of ['name', 'description', 'redirect-uris']) await type(`application-${field}`, '')
            await press('application-save')
            expect(said('registered-application-error')).toBe('Give the app a name.')
            await type('application-name', name)
            await type('application-description', name)
            await type('application-redirect-uris', 'https://b.test/back')
            await press('application-scope-users:read')
          }
          if (act === 'rotate') await press('application-rotate-revoke')
          await press(`application-${act}`)

          const sent = calls.filter((call) => call.method !== 'GET')
          expect(sent.map((call) => `${call.method} ${call.path}`)).toEqual([ROUTES[act]])
          expect(sent[0].headers.get('Idempotency-Key')).toBeTruthy()
          if (versioned && (act === 'save' || act === 'delete')) expect(sent[0].headers.get('If-Match')).toBe('"v1"')
          if (act === 'rotate') expect(sent[0].body).toEqual({ revoke_tokens: true })
          if (act === 'save')
            expect(sent[0].body).toEqual({
              name,
              description: name,
              redirect_uris: ['https://b.test/back'],
              requested_scopes: [],
            })
          const changed = 'This app was changed somewhere else.'
          const error = String(said('registered-application-error') ?? '')
          expect(error.startsWith(changed) ? changed : error).toBe(
            { 200: '', 412: changed, 403: FAILURES[act], 503: FAILURES[act] }[status]
          )
          expect(said('application-saved')).toBe(act === 'save' && status === 200 ? 'Saved.' : undefined)
          expect(said('issued-secret-value')).toBe(act === 'rotate' && status === 200 ? 'hush' : undefined)
          expect(navigation.back).toHaveBeenCalledTimes(act === 'delete' && status === 200 ? 1 : 0)
          await view.unmount()

          // Drawn afresh: what was typed is there only when a proof was asked for.
          view = await render(<RegisteredApplication />)
          await waitFor(() => expect(screen.getByTestId('registered-application')).toBeTruthy())
          const proving = status === 403
          expect(screen.getByTestId('application-name').props.value).toBe(proving && act === 'save' ? name : FULL.name)
          expect(screen.getByTestId('application-rotate-revoke').props.accessibilityState.selected).toBe(
            proving && act === 'rotate'
          )
          await view.unmount()
        }
      ),
      {
        examples: ACTS.flatMap((act) =>
          STATUSES.map((status): [Act, (typeof STATUSES)[number], boolean, string] => [
            act,
            status,
            status !== 503,
            'Writer',
          ])
        ),
      }
    )
  })

  it('sends nothing that was left as it was, which the backend may ask a proof for', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('name', 'description'), word, uris, async (field, typed, returns) => {
        routeParams.current = { id: '7' }
        const calls = serve(
          (call) => scopesAnswer(call.path) ?? json(200, { ...BARE, redirect_uris: returns }, { ETag: '"v1"' })
        )
        const view = await render(<RegisteredApplication />)
        await waitFor(() => expect(screen.getByTestId('registered-application')).toBeTruthy())
        await type(`application-${field}`, typed)
        await press('application-save')
        expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({ [field]: typed })
        await view.unmount()
      }),
      {
        examples: [
          ['name', 'Writer', ['https://a.test/back']],
          ['description', 'Writes', ['https://a.test/back']],
        ],
      }
    )
  })

  it('says why it is not shown, and goes nowhere from a screen already left', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom('unread', 'left'), async (when) => {
        forgetNavigation()
        routeParams.current = { id: '7' }
        const answer = held<Response>()
        const calls = serve((call) => {
          if (call.method === 'DELETE') return answer.promise
          return scopesAnswer(call.path) ?? (when === 'unread' ? json(503, {}) : json(200, BARE))
        })
        const view = await render(<RegisteredApplication />)
        if (when === 'unread')
          await waitFor(() =>
            expect(said('registered-application-error')).toBe("The app couldn't be loaded. Try again in a moment.")
          )
        else {
          await waitFor(() => expect(screen.getByTestId('application-delete')).toBeTruthy())
          // Not awaited: the answer stays out until the screen has gone.
          press('application-delete')
          await waitFor(() => expect(calls.some((call) => call.method === 'DELETE')).toBe(true))
        }
        await view.unmount()
        answer.release(new Response(null, { status: 204 }))
        await new Promise((settle) => setTimeout(settle, 0))
        expect(navigation.back).not.toHaveBeenCalled()
      }),
      { examples: [['unread'], ['left']] }
    )
  })
})
