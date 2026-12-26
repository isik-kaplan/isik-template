import { AgreementGate } from '@/components'

import { ASK_AGAIN_AFTER_MS, type DocumentToAgree } from '@/lib/useAgreements'

import { text } from '../support/backend'
import { forgetNavigation, navigation, routePath } from '../support/navigation'
import { json, serve } from '../support/signedIn/server'
import { kept, locked } from '../support/store'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { AccessibilityInfo, Linking, Text } from 'react-native'

const AGREEMENTS = '/v0/document-agreements/'

const owed: fc.Arbitrary<DocumentToAgree> = fc.record({
  text: fc.uuid(),
  document: fc.stringMatching(/^[a-z]{2,8}$/),
  title: text,
  label: fc.nat(99).map(String),
  language: fc.constant('en'),
  effective_at: fc.constant(null),
  changes: fc.uniqueArray(fc.record({ label: fc.nat(99).map(String), note: text }), {
    selector: ({ label }) => label,
    maxLength: 3,
  }),
  page: fc.webUrl(),
})
const list = fc.uniqueArray(owed, { selector: ({ document }) => document, minLength: 1, maxLength: 3 })
const ONE: DocumentToAgree = {
  text: '11111111-1111-4111-8111-111111111111',
  document: 'terms',
  title: 'Terms',
  label: '2',
  language: 'en',
  effective_at: null,
  changes: [{ label: '2', note: 'Refunds.' }],
  page: 'http://test-project.test/docs/legal/terms/v2',
}
const SILENT: DocumentToAgree = {
  ...ONE,
  text: '22222222-2222-4222-8222-222222222222',
  document: 'privacy',
  changes: [],
}

/** The API: `lists` answers each reading in turn, `saved` each agreeing, and the rest is by path. */
function serving(lists: Response[], saved = json(200, []), rest: Record<string, Response> = {}) {
  return serve(({ method, path }) => {
    if (path !== AGREEMENTS) return (rest[path] ?? json(503, {})).clone()
    if (method === 'POST') return saved.clone()
    return lists.shift() ?? json(503, {})
  })
}

function fresh() {
  forgetNavigation()
  kept.clear()
  locked.current = false
  jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined)
}

const gate = () => (
  <AgreementGate>
    <Text>the app</Text>
  </AgreementGate>
)
const isShown = () => screen.queryByText('the app') !== null
const settle = () => act(async () => new Promise((resolve) => setTimeout(resolve, 0)))

afterEach(() => {
  jest.restoreAllMocks()
  forgetNavigation()
  locked.current = false
  process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = 'true'
})

describe('the legal documents somebody has to agree to', () => {
  it('are asked about together, what changed only where somebody wrote it, and agreed to at once', async () => {
    await fc.assert(
      fc.asyncProperty(list, async (documents) => {
        fresh()
        const open = jest.spyOn(Linking, 'openURL').mockReset().mockResolvedValue(undefined)
        const calls = serving([json(200, documents)])
        const view = await render(gate())
        await screen.findByTestId('agreement')
        expect(isShown()).toBe(false)
        for (const { document, title, changes } of documents) {
          expect(screen.getByTestId(`agreement-title-${document}`).props.children).toBe(`I agree to the ${title}`)
          expect(screen.queryByTestId(`agreement-changes-${document}`) !== null).toBe(changes.length > 0)
          for (const { label, note } of changes)
            expect(screen.getByTestId(`agreement-note-${document}-${label}`).props.children).toBe(note)
          await fireEvent.press(screen.getByTestId(`agreement-read-${document}`))
        }
        expect(open.mock.calls).toEqual(documents.map(({ page }) => [page]))
        for (const box of screen.getAllByRole('checkbox')) {
          expect(screen.getByTestId('agreement-agree').props.accessibilityState.disabled).toBe(true)
          await fireEvent.press(box)
        }
        await fireEvent.press(screen.getByTestId('agreement-agree'))
        await waitFor(() => expect(isShown()).toBe(true))
        const agreed = calls.filter(({ method, path }) => method === 'POST' && path === AGREEMENTS)
        expect(agreed.map(({ body }) => body)).toEqual([{ texts: documents.map((each) => each.text) }])
        expect(agreed[0].headers.get('Accept-Language')).toBe('en')
        await view.unmount()
      }),
      { examples: [[[ONE, SILENT]]] }
    )
  })

  it('go on exactly while every box is ticked, whichever are pressed and however often', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.nat(1), { maxLength: 6 }), async (pressed) => {
        fresh()
        serving([json(200, [ONE, SILENT])])
        const view = await render(gate())
        await screen.findByTestId('agreement')
        for (const each of pressed) await fireEvent.press(screen.getAllByRole('checkbox')[each])

        const ticked = [0, 1].map((box) => pressed.filter((each) => each === box).length % 2 === 1)
        expect(screen.getAllByRole('checkbox').map((box) => box.props.accessibilityState.checked)).toEqual(ticked)
        expect(screen.getByTestId('agreement-agree').props.accessibilityState.disabled).toBe(ticked.includes(false))
        await view.unmount()
      }),
      { examples: [[[0, 1, 0]], [[0, 1]]] }
    )
  })

  it.each(['still owed', 'changed', 'saved already', 'switched off', 'down', 'locked'])(
    'stay on screen after an answer that saved nothing, and never when nothing is owed: %s',
    async (after) => {
      fresh()
      const saved = {
        'still owed': json(200, [SILENT]),
        changed: json(409, { code: 'not_in_force' }),
        'saved already': json(409, { code: 'idempotency_key_not_replayable' }),
        'switched off': json(404, {}),
      }[after]
      const then = { changed: [json(200, [SILENT])], 'saved already': [json(200, [])] }[after] ?? []
      serving([json(200, [ONE]), ...then], saved ?? json(503, {}))
      const view = await render(gate())
      await screen.findByTestId('agreement')
      await fireEvent.press(screen.getByTestId('agreement-tick-terms'))
      locked.current = after === 'locked'
      await fireEvent.press(screen.getByTestId('agreement-agree'))

      if (after === 'saved already' || after === 'switched off') await waitFor(() => expect(isShown()).toBe(true))
      else {
        const failed = after === 'down' || after === 'locked'
        await waitFor(() =>
          expect(screen.getByTestId('agreement-error').props.children).toBe(
            failed
              ? "We couldn't save that. Try again."
              : 'A document changed meanwhile. Check it again before you agree.'
          )
        )
        expect(screen.getByTestId(failed ? 'agreement-terms' : 'agreement-privacy')).toBeTruthy()
      }
      await view.unmount()
    }
  )

  it('lock nobody out when they cannot be read, and are asked for again only after a while', async () => {
    await fc.assert(
      fc.asyncProperty(fc.boolean(), fc.nat(2 * ASK_AGAIN_AFTER_MS), async (lock, later) => {
        fresh()
        locked.current = lock
        const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
        serving([...(lock ? [] : [json(503, {})]), json(200, []), json(200, [ONE])])
        const view = await render(gate())
        await settle()
        expect(isShown()).toBe(true)
        locked.current = false
        routePath.current = '/profile'
        await view.rerender(gate())
        await settle()
        now.mockReturnValue(1_800_000_000_000 + later)
        routePath.current = '/notifications'
        await view.rerender(gate())
        await settle()
        expect(isShown()).toBe(later < ASK_AGAIN_AFTER_MS)
        await view.unmount()
      }),
      {
        examples: [
          [false, ASK_AGAIN_AFTER_MS - 1],
          [true, ASK_AGAIN_AFTER_MS],
        ],
      }
    )
  })

  it.each(['/profile/delete', '/prove', 'switched off'])('are not asked about at all: %s', async (where) => {
    fresh()
    if (where === 'switched off') process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = 'false'
    else routePath.current = where
    const calls = serving([json(200, [ONE])])
    const view = await render(gate())
    await settle()
    expect(isShown()).toBe(true)
    expect(calls).toEqual([])
    await view.unmount()
  })

  it.each([true, false])('come with the ways to leave there are: %s', async (there) => {
    fresh()
    const calls = serving([json(200, [ONE])], undefined, {
      '/v0/users/me/': json(200, { self_deletion: there }),
{%- if cookiecutter.data_export != "excluded" %}
      '/v0/users/me/data-export/': json(200, { enabled: there, exports: [] }),
{%- endif %}
    })
    const view = await render(gate())
    await screen.findByTestId('agreement')
    await settle()
    const led: string[][] = []
{%- if cookiecutter.data_export != "excluded" %}
    for (const [testID, href] of [
      ['agreement-export', '/profile/data-export'],
      ['agreement-delete', '/profile/delete'],
    ]) {
{%- else %}
    for (const [testID, href] of [['agreement-delete', '/profile/delete']]) {
{%- endif %}
      expect(screen.queryByTestId(testID) !== null).toBe(there)
      if (!there) continue
      await fireEvent.press(screen.getByTestId(testID))
      led.push([href])
    }
    expect(navigation.push.mock.calls).toEqual(led)
    await fireEvent.press(screen.getByTestId('agreement-sign-out'))
    await waitFor(() => expect(navigation.replace.mock.calls).toEqual([['/login']]))
    expect(calls.some(({ method, path }) => method === 'DELETE' && path === '/v0/app/auth/session')).toBe(true)
    await view.unmount()
  })
})
