import { RemovePersonPhotoButton } from '@/components/app-admin/RemovePersonPhotoButton'
import { ProfileDetails } from '@/components/app-auth/ProfileDetails'
import { ProfilePhoto } from '@/components/app-auth/ProfilePhoto'
import { PersonPhoto } from '@/components/app/PersonPhoto'

import { mayRemovePhoto } from '@/lib/access'
import { personLabel } from '@/lib/names'
import { photoUrl } from '@/lib/photoUrl'
import { MAXIMUM_BYTES } from '@/lib/useProfilePhoto'

import { address } from '../../support/arbitraries'
import { freshDom } from '../../support/dom'
import { calls, navigation, requestHeaders, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import fc from 'fast-check'
import { beforeEach, describe, expect, vi } from 'vitest'

// The avatar shows a picture once it has loaded, which jsdom never does by itself.
class Loaded {
  onload: (() => void) | null = null
  naturalWidth = 1
  complete = false
  set src(_value: string) {
    queueMicrotask(() => {
      this.complete = true
      this.onload?.()
    })
  }
}

const name = fc.stringMatching(/^[A-Z][a-z]{1,8}$/)
const person = fc.record({
  email: address,
  first_name: fc.oneof(fc.constant(''), name),
  last_name: fc.oneof(fc.constant(''), name),
  username: fc.option(fc.stringMatching(/^[a-z]{3,8}$/), { nil: null }),
})
const JANE = { email: 'jane@example.test', first_name: '', last_name: '', username: null }
const PATH = '/v0/users/u1/photo/?v='

// What each answer to a change says on the page; null for one that took.
const ANSWERS = [
  ['kept', 200, null, null],
  ['too big', 400, { photo: [{ code: 'too_big' }] }, /too big/],
  ['too many pixels', 400, { photo: [{ code: 'too_many_pixels' }] }, /too many pixels/],
  ['no picture', 400, { photo: [{ code: 'not_an_image' }] }, /isn't a picture/],
  ['refused', 403, {}, /Couldn't change your photo/],
  ['changed since', 412, 'current', /changed somewhere else/],
  ['gone since', 412, { current: null }, /Couldn't change your photo/],
  ['offline', 0, null, /Couldn't change your photo/],
] as const

describe('a photo', () => {
  beforeEach(() => {
    vi.stubGlobal('Image', Loaded)
  })

  for (const [answer, status, refusal, says] of ANSWERS)
    for (const act of ['pick', 'remove'] as const)
      test.prop([person, fc.boolean()], {
        examples: [[JANE, true]],
      })(`of one's own is changed against the version read, or says why not: ${act}, ${answer}`, async (user, had) => {
        freshDom()
        const starts = had || act === 'remove'
        const after = { ...user, photo: act === 'pick' ? `${PATH}2` : null }
        const refused = refusal === 'current' ? { current: after } : refusal
        const body = status === 200 ? after : refused
        const sent = vi.fn(async (_input: RequestInfo | URL) => {
          if (status === 0) throw new TypeError('offline')
          return Response.json(body, { status, headers: { ETag: '"next"' } })
        })
        vi.stubGlobal('fetch', sent)
        const onSaved = vi.fn()
        const own = { ...user, etag: '"read"' }
        render(
          <ProfilePhoto
            user={own}
            etag={'"read"'}
            photo={starts ? `http://api.test-project.test${PATH}1` : undefined}
            onSaved={onSaved}
          />
        )
        expect(screen.queryByRole('button', { name: 'Remove photo' }) !== null).toBe(starts)
        if (starts) expect((await screen.findByRole('img')).getAttribute('alt')).toBe(`Photo of ${personLabel(user)}`)

        if (act === 'remove') fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
        else {
          const input = screen.getByLabelText('Choose a picture')
          fireEvent.change(input, { target: { files: [] } })
          fireEvent.change(input, { target: { files: [new File(['png'], 'me.png')] } })
        }

        await waitFor(() => expect(sent).toHaveBeenCalledOnce())
        const request = calls(sent)[0][0] as Request
        expect(request.headers.get('If-Match')).toBe('"read"')
        if (says) expect((await screen.findByRole('alert')).textContent).toMatch(says)
        else await waitFor(() => expect(toast.success).toHaveBeenCalledOnce())
        const handed = status === 200 || refusal === 'current'
        expect(onSaved.mock.calls).toEqual(handed ? [[{ ...after, etag: '"next"' }]] : [])
        expect(navigation.refresh).toHaveBeenCalledTimes(handed ? 1 : 0)
        const has = handed ? act === 'pick' : starts
        await waitFor(() => expect(screen.queryByRole('button', { name: 'Change photo' }) !== null).toBe(has))
      })

  test.prop([fc.integer({ min: 1, max: MAXIMUM_BYTES })])('too big to send is said so without sending it', (over) => {
    freshDom()
    const sent = vi.fn()
    vi.stubGlobal('fetch', sent)
    const user = { email: 'jane@example.test', etag: '"read"' }
    render(<ProfilePhoto user={user} etag={'"read"'} onSaved={vi.fn()} />)
    const opened = vi.spyOn(screen.getByLabelText('Choose a picture'), 'click')
    fireEvent.click(screen.getByRole('button', { name: 'Add a photo' }))
    expect(opened).toHaveBeenCalledOnce()

    const file = Object.defineProperty(new File(['png'], 'me.png'), 'size', { value: MAXIMUM_BYTES + over })
    fireEvent.change(screen.getByLabelText('Choose a picture'), { target: { files: [file] } })

    expect(screen.getByRole('alert').textContent).toMatch(/too big/)
    expect(sent).not.toHaveBeenCalled()
  })

  // One property per answer: drawn among them, some run would miss one.
  for (const [status, tells, refreshes] of [
    [204, 'success', true],
    [412, 'error', true],
    [403, 'error', false],
    [0, 'error', false],
  ] as const)
    test.prop([name], { numRuns: 5 })(
      `of somebody else's is taken down once confirmed, or it says why not: ${status}`,
      async (called) => {
        freshDom()
        const sent = vi.fn(async (_input: RequestInfo | URL) => {
          if (status === 0) throw new TypeError('offline')
          return new Response(status === 204 ? null : '{}', { status })
        })
        vi.stubGlobal('fetch', sent)
        const them = { id: 'u2', name: called }
        render(<RemovePersonPhotoButton person={them} etag={'"read"'} />)
        fireEvent.click(screen.getByRole('button', { name: 'Remove photo' }))
        expect((await screen.findByRole('dialog')).textContent).toContain(`Remove ${called}'s photo?`)
        expect(sent).not.toHaveBeenCalled()

        fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

        await waitFor(() => expect(toast[tells]).toHaveBeenCalledOnce())
        expect((calls(sent)[0][0] as Request).headers.get('If-Match')).toBe('"read"')
        expect(navigation.refresh).toHaveBeenCalledTimes(refreshes ? 1 : 0)
        await waitFor(() => expect(screen.queryByRole('dialog') === null).toBe(refreshes))
      }
    )

  test.prop([person, fc.boolean(), fc.constantFrom('"read"', null)], {
    examples: [true, false].flatMap((on) =>
      ['"read"', null].map((etag): [typeof JANE, boolean, string | null] => [JANE, on, etag])
    ),
  })("of one's own is offered while photos are on and there is a version to change", (user, on, etag) => {
    freshDom()
    render(<ProfileDetails user={Object.assign({ etag }, user)} photosOn={on} />)
    expect(screen.queryByRole('button', { name: 'Add a photo' }) !== null).toBe(on && etag !== null)
  })

  test.prop([name, fc.boolean(), fc.constantFrom('sm' as const, 'lg' as const)], {
    examples: [
      ['Jane', true, 'sm'],
      ['Jane', false, 'lg'],
    ],
  })('beside a name is shown only where there is one', async (called, has, size) => {
    freshDom()
    const { container } = render(
      <PersonPhoto name={called} photo={has ? 'http://api.test/p' : undefined} size={size} />
    )
    if (has) await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    else expect(container.childElementCount).toBe(0)
  })

  const viewer = fc.record({ id: fc.constantFrom('u1', 'u2'), is_superuser: fc.boolean(), manages: fc.boolean() })
  test.prop([viewer, fc.boolean()], {
    examples: [
      [{ id: 'u1', is_superuser: false, manages: true }, false],
      [{ id: 'u1', is_superuser: false, manages: true }, true],
      [{ id: 'u1', is_superuser: true, manages: false }, true],
      [{ id: 'u2', is_superuser: false, manages: true }, false],
      [{ id: 'u1', is_superuser: false, manages: false }, false],
    ],
  })(
    "is a manager's to take down, but never their own there, and a superuser's only a superuser's",
    (viewed, superuser) => {
      const { manages, ...me } = viewed
      const asking = { ...me, permissions: manages ? ['users:manage:user'] : [] }
      expect(mayRemovePhoto(asking as never, { id: 'u2', is_superuser: superuser } as never)).toBe(
        viewed.id !== 'u2' && (viewed.is_superuser || (manages && !superuser))
      )
    }
  )

  test.prop([fc.option(fc.uuid(), { nil: null }), fc.constantFrom('test-project.test', 'admin.test-project.test')], {
    examples: [
      ['p1', 'admin.test-project.test'],
      [null, 'test-project.test'],
    ],
  })("is loaded from the API's own origin, whichever host shows it", async (id, host) => {
    requestHeaders.value = new Headers({ host })
    expect(await photoUrl(id && `${PATH}${id}`)).toBe(id ? `http://api.test-project.test${PATH}${id}` : undefined)
  })
})
