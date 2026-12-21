import { GrantFeatureDialog } from '@/components/app-admin/GrantFeatureDialog'

import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
const people = vi.hoisted(() =>
  vi.fn(async () => ({
    options: [
      { value: 'u2', label: 'Bob' },
      { value: 'u3', label: 'Cy' },
    ],
    hasMore: false,
  }))
)
vi.mock('@/components/app/Filters/RemoteFilter', () => ({ REMOTE_SOURCES: { people } }))

type Props = Parameters<typeof GrantFeatureDialog>[0]
const DECLARED = [{ name: 'webhooks', label: 'Webhooks', description: '', holders: 1 }] as Props['declared']

describe('GrantFeatureDialog, with nobody given', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('grants nothing until a person is picked, then grants to them, named as picked', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 201 }))
    globalThis.fetch = fetchMock
    render(<GrantFeatureDialog declared={DECLARED} />)

    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))
    const dialog = screen.getByRole('dialog')
    const grant = within(dialog).getByRole('button', { name: 'Grant' }) as HTMLButtonElement
    expect(grant.disabled).toBe(true)
    const person = within(dialog).getByRole('combobox', { name: 'Person' }) as HTMLInputElement

    fireEvent.focus(person)
    fireEvent.click(await screen.findByRole('option', { name: 'Cy' }))

    expect(person.value).toBe('Cy')
    expect(grant.disabled).toBe(false)
    // Cleared, it grants to nobody again.
    fireEvent.focus(person)
    fireEvent.click(await screen.findByRole('option', { name: 'Pick a person' }))
    expect(grant.disabled).toBe(true)
    expect(person.value).toBe('Pick a person')
    fireEvent.focus(person)
    fireEvent.click(await screen.findByRole('option', { name: 'Cy' }))
    await userEvent.click(grant)
    const request = (fetchMock.mock.calls as unknown as Request[][])[0][0]
    expect(JSON.parse(await request.text())).toEqual({
      holder: 'u3',
      feature: 'webhooks',
      reference: '',
      expires_at: null,
    })
    expect(toast.success).toHaveBeenCalledWith('Granted.')
    expect(refresh).toHaveBeenCalled()
  })

  it('searches in the words of the other people pickers', async () => {
    let answer!: (found: { options: never[]; hasMore: boolean }) => void
    people.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)))
    render(<GrantFeatureDialog declared={DECLARED} />)
    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))
    const person = screen.getByRole('combobox', { name: 'Person' }) as HTMLInputElement

    fireEvent.focus(person)

    expect(person.placeholder).toBe('Type to search')
    expect(await screen.findByText('Searching...')).toBeTruthy()
    answer({ options: [], hasMore: true })
    expect(await screen.findByText('Nothing matches.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show more' })).toBeTruthy()
  })

  it('says so when the grant fails, and stays open', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 400 }))
    render(<GrantFeatureDialog holder="u2" declared={DECLARED} />)

    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Grant' }))

    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith("That didn't work - try again."))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('asks for nobody when the person is given', async () => {
    render(<GrantFeatureDialog holder="u2" declared={DECLARED} />)

    await userEvent.click(screen.getByRole('button', { name: 'Grant' }))

    expect(within(screen.getByRole('dialog')).queryByRole('combobox', { name: 'Person' })).toBeNull()
    expect(people).not.toHaveBeenCalled()
  })

  it('shows nothing while no feature is declared', () => {
    const { container } = render(<GrantFeatureDialog declared={[]} />)

    expect(container.innerHTML).toBe('')
  })
})
