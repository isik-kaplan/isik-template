import { FeatureChangesForm } from '@/components/app-admin/FeatureChangesForm'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Changes = Parameters<typeof FeatureChangesForm>[0]['changes']

const COLUMNS = [
  { name: 'seats', label: 'seats', kind: 'integer', combine: 'max', baseline: 3 },
  { name: 'priority', label: 'priority', kind: 'boolean', combine: 'any', baseline: false },
  { name: 'formats', label: 'formats', kind: 'list', combine: 'union', baseline: ['pdf'] },
] as const

function changes(over: Partial<Changes> = {}, sets: Record<string, unknown> = {}): Changes {
  return {
    feature: 'pro',
    offered: false,
    adds: false,
    effects: [{ key: 'billing.seats', label: 'seats', columns: [...COLUMNS], sets }],
    ...over,
  } as Changes
}

function answering(status: number) {
  const fetchMock = vi.fn(
    async () => new Response(JSON.stringify({}), { status, headers: { 'Content-Type': 'application/json' } })
  )
  globalThis.fetch = fetchMock
  return async () => {
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled())
    return (await (fetchMock.mock.calls[0] as unknown as [Request])[0].json()) as unknown
  }
}

const save = () => screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
const box = (name: RegExp | string) => screen.getByRole('checkbox', { name }) as HTMLInputElement

describe('FeatureChangesForm', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('shows what the feature sets, and what each column it leaves would be', () => {
    render(<FeatureChangesForm changes={changes({}, { seats: 10, formats: ['pdf', 'csv'] })} mayChange />)

    expect((screen.getByLabelText('seats') as HTMLInputElement).value).toBe('10')
    expect((screen.getByLabelText('formats') as HTMLInputElement).value).toBe('pdf, csv')
    expect(box('priority: Use a different value').checked).toBe(false)
    expect(screen.getByText('Same as everyone: false')).toBeTruthy()
    expect(save().disabled).toBe(true)
    // Only the column left unset says what it would be, and a number is typed on a number pad.
    expect(screen.getAllByText(/^Same as everyone/)).toHaveLength(1)
    expect(screen.getByLabelText('seats').getAttribute('inputmode')).toBe('decimal')
    expect(screen.getByLabelText('formats').getAttribute('inputmode')).toBeNull()
    expect(screen.queryByText('No effects are declared, so holding it changes no values.')).toBeNull()
    const offered = box('Offered')
    expect(document.getElementById(offered.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'Anybody may read what it gives, signed in or not, as on a pricing page.'
    )
  })

  it('types a decimal on a number pad too', () => {
    const price = { name: 'price', label: 'price', kind: 'number', combine: 'min', baseline: 1.5 }
    render(
      <FeatureChangesForm
        changes={changes({
          effects: [{ key: 'billing.price', label: 'price', columns: [price], sets: { price: 2.5 } }],
        } as never)}
        mayChange
      />
    )

    expect(screen.getByLabelText('price').getAttribute('inputmode')).toBe('decimal')
  })

  it('shows a set switch as a switch and set text as text, never the other', () => {
    render(<FeatureChangesForm changes={changes({}, { seats: 4, priority: true })} mayChange />)

    expect(box('priority: on').checked).toBe(true)
    expect(screen.queryByRole('textbox', { name: 'priority' })).toBeNull()
    expect(screen.queryByRole('checkbox', { name: 'seats: on' })).toBeNull()
  })

  it('saves the offer alone', async () => {
    const sent = answering(200)
    render(<FeatureChangesForm changes={changes({ offered: true })} mayChange />)

    await userEvent.click(box('Offered'))
    await userEvent.click(save())

    expect(await sent()).toEqual({ feature: 'pro', offered: false, effects: {} })
  })

  it('saves what was asked once back from proving who is acting', () =>
    afterProving(async (sent) => {
      const body = { feature: 'pro', offered: true, effects: {} }
      returningFrom('feature-changes:save', body, '/features/pro')
      render(<FeatureChangesForm changes={changes()} mayChange />)

      expect(await (await sent('POST', '/v0/feature-changes/change/')).json()).toEqual(body)
    }))

  it('sends only what changed: a column set, one cleared, a switch, a list, and the offer', async () => {
    const sent = answering(200)
    render(<FeatureChangesForm changes={changes({}, { seats: 10 })} mayChange />)

    await userEvent.click(box('Offered'))
    await userEvent.clear(screen.getByLabelText('seats'))
    await userEvent.click(box('seats: Use a different value'))
    await userEvent.click(box('priority: Use a different value'))
    await userEvent.click(box('priority: on'))
    await userEvent.click(box('formats: Use a different value'))
    await userEvent.clear(screen.getByLabelText('formats'))
    await userEvent.type(screen.getByLabelText('formats'), 'pdf, , csv')
    await userEvent.click(save())

    expect(await sent()).toEqual({
      feature: 'pro',
      offered: true,
      effects: { 'billing.seats': { seats: null, priority: true, formats: ['pdf', 'csv'] } },
    })
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Saved. The new values apply now.'))
    expect(refresh).toHaveBeenCalled()
  })

  it('says when it could not save', async () => {
    const sent = answering(400)
    render(<FeatureChangesForm changes={changes()} mayChange />)

    await userEvent.click(box('seats: Use a different value'))
    await userEvent.type(screen.getByLabelText('seats'), '0')
    await userEvent.click(save())

    // As typed, for the backend to refuse: the field holds the baseline it started from, then the digit.
    expect(await sent()).toEqual({ feature: 'pro', effects: { 'billing.seats': { seats: '30' } } })
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('Could not save these values.'))
  })

  it('shows what everyone gets against its default, with nothing to offer, and an add-on as what it adds', () => {
    const { unmount } = render(<FeatureChangesForm changes={changes({ feature: null, offered: null })} mayChange />)
    expect(screen.queryByRole('checkbox', { name: 'Offered' })).toBeNull()
    expect(screen.getByText('Default: 3')).toBeTruthy()
    unmount()

    render(<FeatureChangesForm changes={changes({ adds: true })} mayChange />)
    expect(box("seats: Add to everyone's value")).toBeTruthy()
  })

  it('says when no effect is declared, and is only read without the permission', () => {
    render(<FeatureChangesForm changes={changes({ effects: [] })} mayChange={false} />)

    expect(screen.getByText('No effects are declared, so holding it changes no values.')).toBeTruthy()
    expect(box('Offered').disabled).toBe(true)
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
  })
})
