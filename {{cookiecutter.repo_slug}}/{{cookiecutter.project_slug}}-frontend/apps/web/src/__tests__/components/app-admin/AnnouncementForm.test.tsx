import { AnnouncementForm } from '@/components/app-admin/AnnouncementForm'

import { confirming, pressing } from '@/__tests__/support/confirming'
import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const push = vi.fn()
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }))

type Props = Parameters<typeof AnnouncementForm>[0]
const DRAFT = {
  id: 'n1',
  title: 'Down on Sunday',
  body: 'From 8 to 9.',
  audience: { labels: ['press', 'partner'], is_staff: ['true'] },
  channels: ['inbox', 'email'],
  forced: false,
  marketing: false,
  status: 'draft',
} as unknown as NonNullable<Props['draft']>
const EVERYBODY = {}
// The same people, held in another order.
const AUDIENCE = { is_staff: ['true'], labels: ['partner', 'press'] }

const show = (props: Partial<Props> = {}) =>
  render(<AnnouncementForm audience={EVERYBODY} people={3} channels={['inbox', 'email', 'push']} mayForce {...props} />)
const showDraft = (props: Partial<Props> = {}) => show({ draft: DRAFT, etag: '"7"', audience: AUDIENCE, ...props })
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
const box = (name: RegExp) => screen.getByLabelText(name) as HTMLInputElement
const checked = () =>
  screen
    .getAllByRole('checkbox')
    .concat(screen.getAllByRole('radio'))
    .filter((each) => (each as HTMLInputElement).checked)
    .map((each) => (each as HTMLInputElement).value)

function answering(status: number, body: unknown) {
  const sent = vi.fn(
    async (_request: Request) =>
      new Response(body === null ? null : JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      })
  )
  globalThis.fetch = sent as unknown as typeof fetch
  return () => sent.mock.calls[0][0]
}

describe('AnnouncementForm', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('saves a new one as a draft for the people the page found, then opens it to be sent', async () => {
    const sent = answering(201, DRAFT)
    show({ audience: { labels: ['press'] } })

    expect(checked()).toEqual(['inbox', 'willing'])
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete draft' })).toBeNull()
    expect(screen.queryByText('Save the draft before sending it.')).toBeNull()
    await userEvent.type(box(/^Title/), 'Hello')
    await userEvent.type(box(/^Message/), 'There.')
    // Picked last to first, sent in the order there are.
    await userEvent.click(box(/^Email/))
    await userEvent.click(box(/^Inbox/))
    expect(checked()).toEqual(['email', 'willing'])
    await userEvent.click(box(/^Inbox/))
    await userEvent.click(button('Save draft'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/one-off-notices/'])
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(await request.json()).toEqual({
      title: 'Hello',
      body: 'There.',
      audience: { labels: ['press'] },
      channels: ['inbox', 'email'],
      forced: false,
      marketing: false,
    })
    expect(toast.success).toHaveBeenCalledWith('Draft saved.')
    expect(push).toHaveBeenCalledWith('/announcements/n1')
    expect(button('Save draft').disabled).toBe(true)
  })

  it('names each group of choices, and says what each choice does', () => {
    const { unmount } = show()
    expect(screen.getAllByRole('group').map((group) => group.querySelector('legend')?.textContent)).toEqual([
      'Where it goes',
      'People who turned these off',
    ])
    expect(screen.getAllByRole('radio').map((radio) => radio.closest('label')?.textContent)).toEqual([
      'Leave them outFor news about the service, such as planned maintenance.',
      "It's marketing: only people who asked for itFor offers and promotions. These are off unless somebody turned them on.",
      'Send it to them tooOnly for something they have to know. Never for marketing.',
    ])
    const primary = button('Save draft').className
    unmount()
    // Beside Send, saving is the lesser of the two.
    showDraft()
    expect(button('Save draft').className).not.toBe(primary)
  })

  it('offers only the channels there are, and none picked saves nothing', async () => {
    show({ channels: ['email'] })

    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect(button('Save draft').disabled).toBe(true)
    await userEvent.click(box(/^Email/))
    expect(button('Save draft').disabled).toBe(false)
  })

  it.each([
    [/^Send it to them too/, { forced: true, marketing: false }],
    [/^It's marketing/, { forced: false, marketing: true }],
  ])('sends %s as chosen, against the version it opened on, then reads the page again', async (choice, chosen) => {
    const sent = answering(200, DRAFT)
    showDraft()

    expect(checked()).toEqual(['inbox', 'email', 'willing'])
    await userEvent.click(box(choice))
    await userEvent.click(button('Save draft'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['PATCH', '/v0/one-off-notices/n1/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(await request.json()).toMatchObject({ title: 'Down on Sunday', audience: AUDIENCE, ...chosen })
    expect(refresh).toHaveBeenCalled()
    expect(push).not.toHaveBeenCalled()
  })

  it('offers forcing only to whoever may, or on a draft that is forced already', () => {
    const forced = { ...DRAFT, forced: true }
    const { unmount } = show({ mayForce: false })
    expect(screen.getAllByRole('radio')).toHaveLength(2)
    unmount()
    const again = showDraft({ mayForce: false, draft: forced })
    expect(checked()).toContain('forced')
    again.unmount()
    showDraft({ draft: { ...DRAFT, marketing: true } })
    expect(checked()).toContain('marketing')
  })

  it.each([
    ['its title', () => userEvent.type(box(/^Title/), '!'), {}],
    ['its message', () => userEvent.type(box(/^Message/), '!'), {}],
    ['where it goes', () => userEvent.click(box(/^Email/)), {}],
    ['whom it reaches', () => userEvent.click(box(/^It's marketing/)), {}],
    ['who gets it', async () => {}, { audience: {} }],
    ['who gets it, from everybody', async () => {}, { draft: { ...DRAFT, audience: undefined } }],
  ])('waits for a change to %s to be saved before it can be sent', async (_what, change, props) => {
    showDraft()
    expect(button('Send').disabled).toBe(false)
    expect(screen.queryByText('Save the draft before sending it.')).toBeNull()
    document.body.innerHTML = ''
    showDraft(props)
    await change()

    expect(button('Send').disabled).toBe(true)
    expect(screen.getByText('Save the draft before sending it.')).toBeTruthy()
  })

  it.each([0, undefined])('sends nothing to %s people', (people) => {
    showDraft({ people })

    expect(button('Send').disabled).toBe(true)
  })

  it('says how many it goes to, and sends it against the version read once confirmed', async () => {
    const sent = answering(200, { ...DRAFT, status: 'sending' })
    showDraft()

    await userEvent.click(button('Send'))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Send it to 3 people?')
    expect(dialog.textContent).toContain("It can't be changed or taken back once it's sent.")
    await userEvent.click(button('Send'))

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['POST', '/v0/one-off-notices/n1/send/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(request.headers.get('Idempotency-Key')).toBeTruthy()
    expect(toast.success).toHaveBeenCalledWith("It's on its way.")
    expect(refresh).toHaveBeenCalled()
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  it('deletes a draft against the version it opened on, then goes back to the list', async () => {
    const sent = answering(204, null)
    showDraft()

    await confirming(button('Delete draft'), "Delete this draft?What was written is gone. This can't be undone.")

    const request = sent()
    expect([request.method, new URL(request.url).pathname]).toEqual(['DELETE', '/v0/one-off-notices/n1/'])
    expect(request.headers.get('If-Match')).toBe('"7"')
    expect(toast.success).toHaveBeenCalledWith('Draft deleted.')
    expect(push).toHaveBeenCalledWith('/announcements')
    expect(button('Delete draft').disabled).toBe(true)
  })

  const act = async (name: string) => {
    await pressing(button(name))
    if (name === 'Send') {
      await screen.findByRole('dialog')
      await userEvent.click(button('Send'))
    }
  }

  it.each(['Save draft', 'Send', 'Delete draft'])(
    'reads the page again when %s finds it changed since',
    async (name) => {
      answering(412, { detail: 'Changed.', code: 'precondition_failed', current: DRAFT })
      showDraft()

      await act(name)

      expect(refresh).toHaveBeenCalled()
      expect(push).not.toHaveBeenCalled()
      expect(toast.success).not.toHaveBeenCalled()
    }
  )

  it.each([
    ['Save draft', 'Could not save the announcement.'],
    ['Send', 'Could not send the announcement.'],
    ['Delete draft', 'Could not delete the draft.'],
  ])('says so in its own words when %s fails with nothing to show', async (name, said) => {
    answering(500, null)
    showDraft()

    await act(name)

    expect(toast.error).toHaveBeenCalledWith(said)
  })

  it('makes it as it was asked, once they are back from proving it is them', () =>
    afterProving(async (sent) => {
      const changes = { title: 'Hello', body: 'There.' }
      returningFrom('announcements:save', { changes, version: null }, '/announcements/new')
      show()

      expect(await (await sent('POST', '/v0/one-off-notices/')).json()).toEqual(changes)
    }))
})
