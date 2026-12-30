/// <reference types="vite/client" />
import { type Drawn } from '../../support/arbitraries'
import { type Answers, FULL_WORLD, type Visitor, backend, placeOf, world } from '../../support/backend'
import { freshDom } from '../../support/dom'
import { requestCookies, requestHeaders } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { render, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { beforeAll, describe, expect, vi } from 'vitest'

// MFA__ENABLED, switched per example; everything else in access as it is.
const mfa = vi.hoisted(() => ({ on: true }))
vi.mock('@/lib/access', async (actual) => ({
  ...(await actual<typeof import('@/lib/access')>()),
  mfaIsOn: () => mfa.on,
}))

// Globbed, so a new layout is swept the day it lands.
const found = import.meta.glob('../../../src/app/**/layout.tsx')

const layouts = Object.entries(found).map(([file, load]) => ({
  segment: file.replace('../../../src/app/', '').replace(/\/?layout\.tsx$/, ''),
  load: load as () => Promise<{ default: (props: { children: React.ReactNode }) => unknown }>,
}))

// The segments a visitor must be signed in to see anything of: pinned, so a gate dropped is a failure here.
const GATED = ['admin', 'applications', 'profile', 'webhooks']

const MARKER = 'the page this layout wraps'

// The app's host and the admin's, the admin with its sidebar left collapsed.
const HOSTS: { host: string; cookies: Record<string, string> }[] = [
  { host: 'test-project.test', cookies: { sessionid: 'abc' } },
  { host: 'admin.test-project.test', cookies: { sessionid: 'abc', sidebar_state: 'false' } },
]

async function wrap(
  layout: (typeof layouts)[number],
  visitor: Visitor,
  answering: Answers,
  w: Drawn<typeof world>,
  { host, cookies } = HOSTS[0]
) {
  freshDom()
  requestHeaders.value = new Headers({ host, cookie: 'sessionid=abc' })
  requestCookies.value = cookies
  vi.stubGlobal('fetch', backend(w, visitor, answering) as unknown as typeof fetch)
  try {
    const { default: Layout } = await layout.load()
    const node = await Layout({ children: <p>{MARKER}</p> })
    render(<>{(await resolveServerTree(node as React.ReactNode)) as React.ReactNode}</>)
    // A root layout's <html> and <body> are hoisted into the document, so the whole document is read.
    return {
      stopped: false,
      leaked: document.documentElement.innerHTML.includes(MARKER),
      surface: document.documentElement.getAttribute('data-surface'),
    }
  } catch (error) {
    const message = (error as Error).message
    if (message !== 'NEXT_NOT_FOUND' && !message.startsWith('NEXT_REDIRECT')) throw error
    return { stopped: true, leaked: false, surface: null }
  }
}

describe('every layout', () => {
  beforeAll(async () => {
    await Promise.all(layouts.map((layout) => layout.load()))
  })

  test('has its gated segments found by the sweep', () => {
    expect(layouts.map((layout) => layout.segment)).toEqual(
      // Webhooks and applications are left out of a project generated without them.
      expect.arrayContaining(GATED.filter((s) => s !== 'webhooks' && s !== 'applications'))
    )
  })

  test.prop([fc.constantFrom('#036307', '#7a1fa2')])(
    "wears the project's own colours once it has some",
    async (primary) => {
      freshDom()
      requestHeaders.value = new Headers({ host: HOSTS[0].host })
      vi.stubGlobal('fetch', backend(FULL_WORLD, 'anonymous', 'everything') as unknown as typeof fetch)
      vi.resetModules()
      const theme = { cssVars: { light: { primary }, dark: {} } }
      vi.doMock('@{{ cookiecutter.repo_slug }}/brand/theme.json', () => ({ default: theme }))
      const { default: Themed } = await import('@/app/layout')
      render(
        <>{(await resolveServerTree((await Themed({ children: MARKER })) as React.ReactNode)) as React.ReactNode}</>
      )
      expect(document.head.innerHTML).toContain(`--primary:${primary}`)
      vi.doUnmock('@{{ cookiecutter.repo_slug }}/brand/theme.json')
    }
  )

  test.prop([world, fc.constantFrom<Answers>('everything', 'no collections', 'nothing at all')])(
    'never shows a gated page to somebody signed out',
    async (w, answering) => {
      for (const layout of layouts.filter((l) => GATED.some((segment) => l.segment.startsWith(segment)))) {
        const wrapped = await wrap(layout, 'anonymous', answering, w)
        expect(wrapped.leaked, layout.segment).toBe(false)
      }
    }
  )

  // Pinned: the profile's shell with /users/me/ down, named by the session alone.
  test.prop([world, fc.constantFrom<Visitor>('member', 'staff', 'superuser')], {
    examples: [[{ ...FULL_WORLD, down: [placeOf('/v0/users/me/')] }, 'member']],
    numRuns: 26,
  })('shows its page to somebody signed in', async (w, visitor) => {
    for (const layout of layouts)
      for (const where of HOSTS) {
        const wrapped = await wrap(layout, visitor, 'everything', w, where)
        expect(wrapped.stopped || wrapped.leaked, layout.segment).toBe(true)
        // Each of these asks the backend whether there is anything for this visitor, and stops when the answer is no.
        if (!['applications', 'admin'].some((segment) => layout.segment.startsWith(segment)))
          expect(wrapped.leaked, layout.segment).toBe(true)
        // The root layout dresses the admin's host in the admin's look, and only that host.
        if (layout.segment === '') expect(wrapped.surface).toBe(where.host.startsWith('admin.') ? 'admin' : null)
      }
  })

  test.prop([world, fc.constantFrom<Visitor>('member', 'staff', 'superuser')])(
    'keeps the admin from somebody signed in whom the backend could not say who they are',
    async (w, visitor) => {
      for (const layout of layouts.filter((l) => l.segment.startsWith('admin'))) {
        const wrapped = await wrap(layout, visitor, 'nothing at all', w)
        expect(wrapped.leaked, layout.segment).toBe(false)
      }
    }
  )

  test.prop([world])('reminds somebody signed in of a second factor coming due, only while MFA is on', async (w) => {
    const root = layouts.find((layout) => layout.segment === '')!
    const second_factor = { required: true, required_from: '2027-01-15', reason: 'policy' as const, has: false }
    for (const on of [true, false]) {
      mfa.on = on
      // In English, so the date reads as the check spells it.
      await wrap(root, 'member', 'everything', { ...w, me: { ...w.me, language: 'en', second_factor }, down: [] })
      const reminded = () => document.body.textContent?.includes('from January 15, 2027') ?? false
      if (on) await waitFor(() => expect(reminded()).toBe(true))
      else expect(reminded()).toBe(false)
    }
    mfa.on = true
  })

  test.prop([world])('shows the signed-out pages to somebody signed out', async (w) => {
    for (const layout of layouts.filter((l) => !GATED.some((segment) => l.segment.startsWith(segment)))) {
      const wrapped = await wrap(layout, 'anonymous', 'everything', w)
      expect(wrapped.leaked, layout.segment).toBe(true)
    }
  })
})
