import { AgreementGate } from '@/components/app-legal/AgreementGate'

import type { DocumentToAgree } from '@/lib/agreements'
import { ASK_AGAIN_AFTER_MS } from '@/lib/useAgreements'

import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const at = vi.hoisted(() => ({ pathname: '/', search: '' }))
vi.mock('next/navigation', () => ({
  usePathname: () => at.pathname,
  useSearchParams: () => new URLSearchParams(at.search),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))
vi.mock('@/lib/apiOrigin', () => ({ apiOrigin: () => 'http://api.test' }))
const watched = vi.hoisted(() => vi.fn())
vi.mock('@/components/app/SessionWatcher', () => ({ SessionWatcher: () => watched() ?? null }))
const createApi = vi.hoisted(() => vi.fn())
vi.mock('@/lib/apiClients', () => ({ createApi }))

const documentsToAgree = vi.fn()
const agreeToDocuments = vi.fn()
const me = vi.fn()
{%- if cookiecutter.data_export != "excluded" %}
const dataExports = vi.fn()
{%- endif %}

const answered = (status: number, data?: unknown) => ({ data, response: new Response(null, { status }) })

const TERMS: DocumentToAgree = {
  text: 'text-1',
  document: 'terms-of-service',
  title: 'Terms of Service',
  label: '3',
  language: 'en',
  effective_at: null,
  changes: [
    { label: '3', note: 'Shorter words.\nSame rules.' },
    { label: '2', note: 'Refunds.' },
  ],
  page: 'http://example.test/docs/legal/terms-of-service/v3',
}
const PRIVACY: DocumentToAgree = {
  ...TERMS,
  text: 'text-2',
  document: 'privacy-policy',
  title: 'Privacy Policy',
  changes: [],
  page: 'http://example.test/docs/legal/privacy-policy/v1',
}

const gate = () => (
  <AgreementGate>
    <p>the page</p>
  </AgreementGate>
)
const agreeButton = () => screen.getByRole('button', { name: 'Continue' }) as HTMLButtonElement
// Long enough for an answer to be shown.
const boxes = () => screen.getAllByRole<HTMLInputElement>('checkbox')
async function agreeToAll() {
  for (const box of boxes()) if (!box.checked) await userEvent.click(box)
  await userEvent.click(agreeButton())
}
const settled = () => new Promise((resolve) => setTimeout(resolve, 0))

async function opened(owed: DocumentToAgree[] = [TERMS, PRIVACY]) {
  documentsToAgree.mockResolvedValueOnce(answered(200, owed))
  const view = render(gate())
  await screen.findByRole('heading', { level: 1 })
  // What else there is has been asked for, answered, and that answer shown.
  await vi.waitFor(() => expect(me).toHaveBeenCalled())
  await act(settled)
  return view
}

beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(at, { pathname: '/', search: '' })
  createApi.mockReturnValue({
    documentsToAgree,
    agreeToDocuments,
    me,
{%- if cookiecutter.data_export != "excluded" %}
    dataExports,
{%- endif %}
  })
  me.mockResolvedValue(answered(503))
{%- if cookiecutter.data_export != "excluded" %}
  dataExports.mockResolvedValue(answered(503))
{%- endif %}
})

afterEach(() => {
  // Before the mocks go: an effect still to run would find createApi giving nothing.
  cleanup()
  vi.restoreAllMocks()
})

describe('AgreementGate', () => {
  it('asks for every document together, in place of the page', async () => {
    await opened()

    expect(createApi).toHaveBeenCalledWith('http://api.test')
    expect(screen.queryByText('the page')).toBeNull()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Before you go on')
    expect(screen.getByText("Please read what's below and agree to it.")).toBeTruthy()

    const terms = screen.getByRole('region', { name: 'Terms of Service' })
    expect(terms.querySelector('h2')?.textContent).toBe('What changed')
    expect([...terms.querySelectorAll('dt')].map((each) => each.textContent)).toEqual(['Version 3', 'Version 2'])
    const notes = [...terms.querySelectorAll('dd')]
    expect(notes.map((each) => each.textContent)).toEqual(['Shorter words.\nSame rules.', 'Refunds.'])
    expect(notes[0].className).toContain('whitespace-pre-line')

    const privacy = screen.getByRole('region', { name: 'Privacy Policy' })
    expect(privacy.querySelector('h2')).toBeNull()
    expect(privacy.querySelector('dl')).toBeNull()

    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.textContent)).toEqual([
      'Read it: Terms of Service (opens in a new tab)',
      'Read it: Privacy Policy (opens in a new tab)',
    ])
    expect(links.map((link) => link.getAttribute('href'))).toEqual([TERMS.page, PRIVACY.page])
    expect(links.map((link) => link.getAttribute('target'))).toEqual(['_blank', '_blank'])
    expect(screen.queryByRole('alert')).toBeNull()
    expect(watched).toHaveBeenCalled()
  })

  it('goes on only once every document is ticked, none of them beforehand', async () => {
    await opened()
    const terms = screen.getByRole<HTMLInputElement>('checkbox', { name: 'I agree to the Terms of Service' })
    const privacy = screen.getByRole<HTMLInputElement>('checkbox', { name: 'I agree to the Privacy Policy' })
    const standing = () => [terms.checked, privacy.checked, agreeButton().disabled]
    expect(standing()).toEqual([false, false, true])

    await userEvent.click(privacy)
    expect(standing()).toEqual([false, true, true])
    await userEvent.click(screen.getByText('I agree to the Terms of Service'))
    expect(standing()).toEqual([true, true, false])
    await userEvent.click(privacy)
    expect(standing()).toEqual([true, false, true])
  })

  it('starts a screen reader at its heading', async () => {
    await opened()

    const heading = screen.getByRole('heading', { level: 1 })
    expect(document.activeElement).toBe(heading)
    // Reached by the page alone, never by the Tab key.
    expect([heading.tabIndex, heading.closest('div[tabindex]')?.getAttribute('tabindex')]).toEqual([-1, '-1'])
  })

  it('shows the page while nothing is known, and after when nothing is owed', async () => {
    documentsToAgree.mockResolvedValue(answered(200, []))
    render(gate())

    expect(screen.getByText('the page')).toBeTruthy()
    await settled()
    expect(screen.getByText('the page')).toBeTruthy()
    expect(document.activeElement).toBe(document.body)
  })

  it.each([
    ['the server fails', () => Promise.resolve(answered(503))],
    ['nothing answers', () => Promise.reject(new TypeError('offline'))],
  ])('lets them go on when %s, and asks again on the next page', async (_, answer) => {
    documentsToAgree.mockImplementationOnce(answer)
    const { rerender } = render(gate())
    await settled()
    expect(screen.getByText('the page')).toBeTruthy()

    documentsToAgree.mockResolvedValue(answered(200, [TERMS]))
    at.pathname = '/profile/emails'
    rerender(gate())

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
    expect(documentsToAgree).toHaveBeenCalledTimes(2)
  })

  it('asks again on a page opened five minutes later, and on none before', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    documentsToAgree.mockResolvedValue(answered(200, []))
    const { rerender } = render(gate())
    await settled()

    now.mockReturnValue(1_800_000_000_000 + ASK_AGAIN_AFTER_MS - 1)
    at.pathname = '/profile/emails'
    rerender(gate())
    await settled()
    expect(documentsToAgree).toHaveBeenCalledTimes(1)

    now.mockReturnValue(1_800_000_000_000 + ASK_AGAIN_AFTER_MS)
    at.pathname = '/profile/sessions'
    rerender(gate())
    await settled()
    expect(documentsToAgree).toHaveBeenCalledTimes(2)
    expect(ASK_AGAIN_AFTER_MS).toBe(300_000)
  })

  it('asks nothing on a page that opens without agreeing, and asks on the way out of it', async () => {
    at.pathname = '/auth/prove'
    documentsToAgree.mockResolvedValue(answered(200, [TERMS]))
    const { rerender } = render(gate())
    await settled()
    expect(documentsToAgree).not.toHaveBeenCalled()

    at.pathname = '/'
    rerender(gate())
    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()

    Object.assign(at, { pathname: '/profile/details', search: 'unagreed=1' })
    rerender(gate())
    expect(screen.getByText('the page')).toBeTruthy()

    // The same page without having come from the question is any other page.
    at.search = ''
    rerender(gate())
    expect(screen.queryByText('the page')).toBeNull()
    expect(documentsToAgree).toHaveBeenCalledTimes(1)
  })

  it('agrees to all of them at once and opens the page they were going to', async () => {
    await opened()
    let answer: (value: unknown) => void = () => undefined
    agreeToDocuments.mockReturnValue(new Promise((resolve) => (answer = resolve)))

    await agreeToAll()
    expect(agreeButton().disabled).toBe(true)
    answer(answered(200, []))

    const page = await screen.findByText('the page')
    expect(agreeToDocuments.mock.calls).toEqual([[['text-1', 'text-2'], expect.stringMatching(/^[0-9a-f-]{36}$/)]])
    expect(documentsToAgree).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(page.parentElement)
  })

  it('asks about a later version without an error left over from the last answer', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    const { rerender } = await opened()
    agreeToDocuments.mockResolvedValue(answered(200, []))
    await agreeToAll()
    await screen.findByText('the page')

    now.mockReturnValue(1_800_000_000_000 + ASK_AGAIN_AFTER_MS)
    documentsToAgree.mockResolvedValue(answered(200, [{ ...TERMS, text: 'text-9' }]))
    at.pathname = '/profile/emails'
    rerender(gate())

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows what is still owed when another version came into force meanwhile', async () => {
    await opened()
    agreeToDocuments.mockResolvedValue(answered(200, [PRIVACY]))

    await agreeToAll()

    expect((await screen.findByRole('alert')).textContent).toBe(
      'A document changed meanwhile. Check it again before you agree.'
    )
    expect(screen.queryByRole('region', { name: 'Terms of Service' })).toBeNull()
    expect(agreeButton().disabled).toBe(false)
    // Still being asked, so nothing moves to the top of the page.
    expect(document.activeElement).not.toBe(agreeButton().closest('div[tabindex]'))
  })

  it('fetches the list again when a document changed, and agrees to what it then shows', async () => {
    await opened()
    agreeToDocuments.mockResolvedValueOnce(answered(409))
    documentsToAgree.mockResolvedValueOnce(answered(200, [{ ...TERMS, text: 'text-9' }]))

    await agreeToAll()
    expect((await screen.findByRole('alert')).textContent).toBe(
      'A document changed meanwhile. Check it again before you agree.'
    )

    expect(boxes().map((box) => box.checked)).toEqual([false])
    agreeToDocuments.mockResolvedValueOnce(answered(200, []))
    await agreeToAll()
    expect(await screen.findByText('the page')).toBeTruthy()
    expect(agreeToDocuments.mock.lastCall?.[0]).toEqual(['text-9'])
    expect(agreeToDocuments.mock.calls[0][1]).not.toBe(agreeToDocuments.mock.calls[1][1])
  })

  it.each([
    ['it was saved already', 409, answered(200, [])],
    ['the documents were switched off', 404, answered(404)],
    ['a document changed and the list cannot be read', 409, answered(503)],
  ])('goes on when %s', async (_, status, list) => {
    await opened()
    agreeToDocuments.mockResolvedValue(answered(status))
    documentsToAgree.mockResolvedValueOnce(list)

    await agreeToAll()

    expect(await screen.findByText('the page')).toBeTruthy()
  })

  it.each([
    ['the server fails', () => Promise.resolve(answered(503))],
    ['nothing answers', () => Promise.reject(new TypeError('offline'))],
  ])('says so when %s, keeps the question, and forgets the error on the next try', async (_, answer) => {
    await opened()
    agreeToDocuments.mockImplementationOnce(answer)

    await agreeToAll()
    expect((await screen.findByRole('alert')).textContent).toBe("We couldn't save that. Try again.")
    expect(screen.getByRole('region', { name: 'Terms of Service' })).toBeTruthy()
    expect(agreeButton().disabled).toBe(false)
    expect(documentsToAgree).toHaveBeenCalledTimes(1)

    agreeToDocuments.mockReturnValue(new Promise(() => undefined))
    await agreeToAll()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('offers only signing out until the server says what else there is', async () => {
    await opened([PRIVACY])

    expect(screen.getByText("If you'd rather not agree, you can still:")).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy()
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it.each([
    [true, true],
    [false, false],
  ])('offers deleting the account while people may (%s)', async (self_deletion, offered) => {
    me.mockResolvedValue(answered(200, { self_deletion }))
    await opened()

    const link = screen.queryByRole('link', { name: 'Delete your account' })
    expect(link?.getAttribute('href')).toBe(offered ? '/profile/details?unagreed=1#delete-account' : undefined)
  })
{%- if cookiecutter.data_export != "excluded" %}

  it.each([
    [{ enabled: true, exports: [] }, true],
    [{ enabled: false, exports: [{ id: 'e1' }] }, true],
    [{ enabled: false, exports: [] }, false],
  ])('offers their data while there is any to have: %o', async (standing, offered) => {
    dataExports.mockResolvedValue(answered(200, standing))
    await opened()

    const link = screen.queryByRole('link', { name: 'Download your data' })
    expect(link?.getAttribute('href')).toBe(offered ? '/profile/details?unagreed=1#data-export' : undefined)
  })
{%- endif %}

  it('still asks when what else there is cannot be read', async () => {
    me.mockRejectedValue(new TypeError('offline'))
{%- if cookiecutter.data_export != "excluded" %}
    dataExports.mockRejectedValue(new TypeError('offline'))
{%- endif %}
    await opened([PRIVACY])

    expect(agreeButton()).toBeTruthy()
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })
})
