import { AgreementGate } from '@/components/app-legal/AgreementGate'

import RootLayout from '@/app/layout'
import { type DocumentToAgree, leavingHref, mayStayUnagreed } from '@/lib/agreements'
import { ASK_AGAIN_AFTER_MS } from '@/lib/useAgreements'

import { text } from '../../support/backend'
import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const AGREEMENTS = '/v0/document-agreements/'
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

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
const list = fc.uniqueArray(owed, { selector: ({ title }) => title, minLength: 1, maxLength: 3 })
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
const SILENT: DocumentToAgree = { ...ONE, text: '22222222-2222-4222-8222-222222222222', title: 'Privacy', changes: [] }

type Answer = Response | 'offline'
const given = (answer: Answer) => {
  if (answer === 'offline') throw new TypeError('offline')
  return answer.clone()
}

/** The API: `lists` answers each reading in turn, `saved` each agreeing, and the rest is by path. */
function serving(lists: Answer[], saved: Answer = json(200, []), rest: Record<string, Answer> = {}) {
  const read = vi.fn()
  const agreed: unknown[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : new Request(input, { ...init, signal: undefined })
      const { pathname } = new URL(request.url)
      if (pathname !== AGREEMENTS) return given(rest[pathname] ?? json(200, []))
      if (request.method === 'POST') {
        agreed.push(await request.json())
        return given(saved)
      }
      read()
      return given(lists.shift() ?? json(200, []))
    })
  )
  return { read, agreed }
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 5))
const gate = () => (
  <AgreementGate>
    <p>the page</p>
  </AgreementGate>
)
function begin() {
  freshDom()
  navigation.pathname = '/'
  navigation.searchParams = new URLSearchParams()
}

describe('the legal documents somebody has to agree to', () => {
  test.prop([list], { examples: [[[ONE, SILENT]]] })(
    'are asked about together, what changed only where somebody wrote it, and agreed to at once',
    async (documents) => {
      begin()
      const { agreed } = serving([json(200, documents)])
      render(gate())
      const heading = await screen.findByRole('heading', { level: 1 })
      await waitFor(() => expect(document.activeElement).toBe(heading))
      expect(screen.queryByText('the page')).toBeNull()
      for (const { title, changes, page } of documents) {
        const section = screen.getByRole('region', { name: title })
        expect([...section.querySelectorAll('dd')].map((each) => each.textContent)).toEqual(
          changes.map(({ note }) => note)
        )
        expect(section.querySelector('h2') !== null).toBe(changes.length > 0)
        expect(section.querySelector('a')?.getAttribute('href')).toBe(page)
      }

      const boxes = screen.getAllByRole<HTMLInputElement>('checkbox')
      for (const box of boxes) {
        expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Continue' }).disabled).toBe(true)
        fireEvent.click(box)
      }
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
      const page = await screen.findByText('the page')
      expect(agreed).toEqual([{ texts: documents.map((each) => each.text) }])
      expect(document.activeElement).toBe(page.parentElement)
    }
  )

  test.prop([fc.array(fc.nat(1), { maxLength: 6 })], { examples: [[[0, 1, 0]], [[0, 1]]] })(
    'go on exactly while every box is ticked, whichever are pressed and however often',
    async (pressed) => {
      begin()
      serving([json(200, [ONE, SILENT])])
      render(gate())
      const boxes = await screen.findAllByRole<HTMLInputElement>('checkbox')
      for (const each of pressed) fireEvent.click(boxes[each])

      const ticked = [0, 1].map((box) => pressed.filter((each) => each === box).length % 2 === 1)
      expect(boxes.map(({ checked }) => checked)).toEqual(ticked)
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Continue' }).disabled).toBe(ticked.includes(false))
    }
  )

  const AFTER = ['still owed', 'changed', 'saved already', 'switched off', 'down', 'offline'] as const
  test.prop([fc.constantFrom(...AFTER)], { examples: AFTER.map((after): [typeof after] => [after]) })(
    'stay on screen after an answer that saved nothing, and never when nothing is owed: %s',
    async (after) => {
      begin()
      const saved = {
        'still owed': json(200, [SILENT]),
        changed: json(409, { code: 'not_in_force' }),
        'saved already': json(409, { code: 'idempotency_key_not_replayable' }),
        'switched off': json(404, {}),
        down: json(503, {}),
        offline: 'offline' as const,
      }[after]
      const then = { changed: json(200, [SILENT]), 'saved already': json(200, []) }[after as string]
      serving([json(200, [ONE]), then ?? json(404, {})], saved)
      render(gate())
      fireEvent.click(await screen.findByRole('checkbox'))
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }))

      if (after === 'saved already' || after === 'switched off') {
        expect(await screen.findByText('the page')).toBeTruthy()
        return
      }
      const failed = after === 'down' || after === 'offline'
      expect((await screen.findByRole('alert')).textContent).toBe(
        failed ? "We couldn't save that. Try again." : 'A document changed meanwhile. Check it again before you agree.'
      )
      expect(screen.queryByRole('region', { name: failed ? 'Terms' : 'Privacy' })).toBeTruthy()
    }
  )

  test.prop([fc.constantFrom('down', 'offline'), fc.nat(2 * ASK_AGAIN_AFTER_MS)], {
    examples: [
      ['down', 0],
      ['offline', ASK_AGAIN_AFTER_MS - 1],
      ['down', ASK_AGAIN_AFTER_MS],
    ],
  })('lock nobody out when they cannot be read: %s', async (how, later) => {
    begin()
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    const { read } = serving([how === 'down' ? json(503, {}) : 'offline', json(200, []), json(200, [ONE])])
    const { rerender } = render(gate())
    await settled()
    expect(screen.getByText('the page')).toBeTruthy()

    // The next page asks again at once; answered, the one after it only later.
    navigation.pathname = '/profile/emails'
    rerender(gate())
    await settled()
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    await settled()
    now.mockReturnValue(1_800_000_000_000 + later)
    navigation.pathname = '/profile/sessions'
    rerender(gate())
    await settled()
    await waitFor(() => expect(screen.queryByText('the page') === null).toBe(later >= ASK_AGAIN_AFTER_MS))
    now.mockRestore()
  })

  test.prop([fc.constantFrom('/auth/prove', '/docs/legal/terms/v2', '/whats-new', '/too-many-requests')])(
    'leave the pages open that are needed without agreeing: %s',
    async (pathname) => {
      begin()
      navigation.pathname = pathname
      const { read } = serving([json(200, [ONE])])
      render(gate())
      await settled()
      expect(screen.getByText('the page')).toBeTruthy()
      expect(read).not.toHaveBeenCalled()
      navigation.pathname = '/'
    }
  )

  test.prop([fc.stringMatching(/^[a-z-]{1,12}$/), fc.boolean()], { examples: [['data-export', true]] })(
    'open the page people leave from only on the way from the question',
    (part, fromIt) => {
      const { pathname, searchParams, hash } = new URL(leavingHref(part), 'http://test-project.test')
      expect(hash).toBe(`#${part}`)
      expect(mayStayUnagreed(pathname, fromIt ? searchParams : new URLSearchParams())).toBe(fromIt)
{%- if cookiecutter.oauth_provider != "excluded" %}
      expect(mayStayUnagreed('/auth/oauth/authorize', searchParams)).toBe(false)
{%- endif %}
    }
  )

  const WAYS = ['all', 'none', 'down', 'offline'{% if cookiecutter.data_export != "excluded" %}, 'prepared by staff'{% endif %}] as const
  test.prop([fc.constantFrom(...WAYS)], { examples: WAYS.map((ways): [typeof ways] => [ways]) })(
    'come with the ways to leave there are: %s',
    async (ways) => {
      begin()
      const failing = { down: json(503, {}), offline: 'offline' as const }[ways as string]
{%- if cookiecutter.data_export != "excluded" %}
      const exports = ways === 'prepared by staff' ? [{ id: 'e1' }] : []
{%- endif %}
      serving([json(200, [ONE])], undefined, {
        '/v0/users/me/': failing ?? json(200, { self_deletion: ways === 'all' }),
{%- if cookiecutter.data_export != "excluded" %}
        '/v0/users/me/data-export/': failing ?? json(200, { enabled: ways === 'all', exports }),
{%- endif %}
      })
      render(gate())
      await screen.findByRole('button', { name: 'Log out' })
      await settled()
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: 'Delete your account' }) !== null).toBe(ways === 'all')
      )
{%- if cookiecutter.data_export != "excluded" %}
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: 'Download your data' }) !== null).toBe(
          ways === 'all' || ways === 'prepared by staff'
        )
      )
{%- endif %}
    }
  )
})

describe('every page', () => {
  test.prop([fc.constantFrom('app', 'admin'), fc.constantFrom('now', '2027-01-15', undefined, 'signed out')], {
    examples: [
      ['app', undefined],
      ['app', 'now'],
      ['app', '2027-01-15'],
      ['app', 'signed out'],
      ['admin', undefined],
    ],
  })('asks on the app alone, once no birth date is owed first: %s, %s', async (where, due) => {
    begin()
    requestHeaders.value = new Headers({
      host: where === 'admin' ? 'admin.test-project.test' : 'test-project.test',
      cookie: 'sessionid=abc',
    })
    requestCookies.value = { sessionid: 'abc' }
    const user = { id: '1', email: 'a@example.test', display: 'a', age_due: due }
    serving([json(200, [ONE])], undefined, {
      '/v0/browser/auth/session':
        due === 'signed out'
          ? json(401, { data: { flows: [] }, meta: { is_authenticated: false } })
          : json(200, { data: { user }, meta: { is_authenticated: true } }),
    })
    // Going to the question about a birth date is no navigation jsdom makes.
    navigation.pathname = due === 'now' ? '/auth/age' : '/'
    const tree = await resolveServerTree(await RootLayout({ children: <p>the page</p> }))
    render(<>{tree as React.ReactNode}</>)
    if (where === 'app' && due !== 'now' && due !== 'signed out')
      await screen.findByRole('button', { name: 'Continue' })
    else {
      await settled()
      expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    }
    navigation.pathname = '/'
  })
})
