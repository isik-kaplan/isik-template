import { CONFIG } from '@/config/public'

import { type World, backend, world } from '../../support/backend'
import { freshDom } from '../../support/dom'
import { requestHeaders } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// IMPERSONATION__ENABLED, overridden per example; the rest of the config as the environment has it. A file of its
// own: the start lands the tab on the app, and that left behind with the banner's properties never lets a run end.
const overrides = vi.hoisted(() => ({}) as Record<string, unknown>)
vi.mock('@/config/public', async (actual) => {
  const real = await actual<typeof import('@/config/public')>()
  const CONFIG = new Proxy(real.CONFIG, {
    get: (target, key: string) => (key in overrides ? overrides[key] : target[key as keyof typeof target]),
  })
  return { ...real, CONFIG }
})
const switched = (key: keyof typeof CONFIG, enabled: boolean) => {
  overrides[key] = { ...(CONFIG[key] as object), ENABLED: enabled }
}

async function open(page: (props: never) => unknown, props: object, fetcher: typeof fetch) {
  freshDom()
  requestHeaders.value = new Headers({ host: 'test-project.test', cookie: 'sessionid=abc' })
  vi.stubGlobal('fetch', fetcher)
  render(<>{(await resolveServerTree((await page(props as never)) as React.ReactNode)) as React.ReactNode}</>)
}

const staff = (w: World) => backend(w, 'superuser', 'everything') as unknown as typeof fetch

describe('signing in as somebody', () => {
  test.prop([world, fc.boolean(), fc.boolean(), fc.boolean(), fc.constantFrom(204, 400, 403)])(
    "offers the admin's person page a way in only where it may start, and starts it there",
    async (w, on, holds, active, status) => {
      switched('IMPERSONATION', on)
      // Every read answers: this is about who may start, not about a backend that's down.
      w.down = []
      const person = { ...(w.people[0] ?? w.me), id: '00000000-0000-1000-8000-0000000000aa', is_active: active }
      person.is_superuser = false
      w.people = [person]
      w.me = {
        ...w.me,
        is_staff: true,
        permissions: holds ? ['users:view:user', 'users:impersonate:user'] : ['users:view:user'],
      }
      const { default: PersonPage } = await import('@/app/admin/people/[id]/page')
      await open(PersonPage, { params: Promise.resolve({ id: person.id }) }, staff(w))
      const offered = screen.queryByRole('button', { name: /^Sign in as / })
      expect(offered !== null).toBe(on && holds && active)
      if (offered) {
        fireEvent.click(offered)
        const started = vi.fn(async () => new Response(null, { status }))
        vi.stubGlobal('fetch', started)
        fireEvent.click(await screen.findByRole('button', { name: 'Sign in as them' }))
        await waitFor(() => expect(started).toHaveBeenCalled())
      }
      // Unmounted before the next example: a page left mounted keeps rendering into it.
      cleanup()
      delete overrides.IMPERSONATION
    }
  )

  test.prop([world, fc.constantFrom(...(['started', 'refused', 'forbidden', 'unproven'] as const))])(
    'goes to the app once started, and says why not when refused unless it is only asking for proof',
    async (w, answer) => {
      switched('IMPERSONATION', true)
      w.down = []
      const person = { ...(w.people[0] ?? w.me), id: '00000000-0000-1000-8000-0000000000ab', is_active: true }
      person.is_superuser = false
      w.people = [person]
      w.me = { ...w.me, is_staff: true, permissions: ['users:view:user', 'users:impersonate:user'] }
      const { default: PersonPage } = await import('@/app/admin/people/[id]/page')
      await open(PersonPage, { params: Promise.resolve({ id: person.id }) }, staff(w))
      fireEvent.click(screen.getByRole('button', { name: /^Sign in as / }))
      const replies = {
        started: () => new Response(null, { status: 204 }),
        refused: () => new Response('{}', { status: 400 }),
        forbidden: () => new Response('{}', { status: 403 }),
        unproven: () => new Response('{}', { status: 403, headers: { 'X-Reauthentication-Required': '1' } }),
      }
      const started = vi.fn(async () => replies[answer]())
      vi.stubGlobal('fetch', started)
      // jsdom can't navigate: where the tab is sent is read off a stand-in.
      const location = { href: '', origin: 'http://admin.test-project.test', pathname: '/people/x', search: '' }
      vi.stubGlobal('location', location)
      const confirm = await screen.findByRole('button', { name: 'Sign in as them' })
      fireEvent.click(confirm)
      await waitFor(() => expect(started).toHaveBeenCalled())
      // Started, the tab goes to the app; asked for proof, to prove it; refused, it stays to try again.
      if (answer === 'started') await waitFor(() => expect(location.href).not.toBe(''))
      else if (answer === 'unproven') await waitFor(() => expect(location.href).toContain('/auth/prove'))
      else await waitFor(() => expect(confirm.hasAttribute('disabled')).toBe(false))
      vi.unstubAllGlobals()
      cleanup()
      delete overrides.IMPERSONATION
    }
  )
})
