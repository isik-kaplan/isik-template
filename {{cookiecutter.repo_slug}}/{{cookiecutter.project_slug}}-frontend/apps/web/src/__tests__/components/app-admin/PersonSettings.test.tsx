import { PersonSettings, valueFrom } from '@/components/app-admin/PersonSettings'

import { afterProving, returningFrom } from '@/__tests__/support/proving'

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const refresh = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))

type Setting = Parameters<typeof PersonSettings>[0]['settings'][number]
const setting = (name: string, value: unknown, origin = 'default', reason: string | null = null) =>
  ({ name, label: name, description: `About ${name}`, value, origin, source: null, reason }) as Setting

function answering(...statuses: number[]) {
  const fetchMock = vi.fn(async () => new Response('[]', { status: statuses.shift() }))
  globalThis.fetch = fetchMock
  return fetchMock
}

async function body(fetchMock: ReturnType<typeof vi.fn>) {
  const request = fetchMock.mock.calls[0][0] as Request
  return [new URL(request.url).pathname, JSON.parse(await request.text())]
}

describe('valueFrom', () => {
  it.each([
    [true, 'false', false],
    [false, 'true', true],
    [30, '45', 45],
    ['a', 'b', 'b'],
    [null, 'x', 'x'],
  ])('reads %j typed as the current value', (current, text, expected) => {
    expect(valueFrom(current, text)).toEqual(expected)
  })
})

describe('PersonSettings', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('shows each setting with why it has its value, a forced one with its reason', () => {
    render(
      <PersonSettings
        holder="u2"
        settings={[
          setting('days', 30, 'own'),
          setting('two_factor', true, 'forced', 'Billing team.'),
          setting('note', null),
        ]}
        mayForce={false}
      />
    )

    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'daysTheir choiceAbout days30',
      'two_factorForcedForced: Billing team.Yes',
      'noteDefaultAbout note-',
    ])
    expect(screen.queryAllByRole('button')).toEqual([])
    const [own, forced] = screen.getAllByRole('listitem')
    expect(within(own).getByText('Their choice').getAttribute('data-variant')).toBe('outline')
    expect(within(forced).getByText('Forced').getAttribute('data-variant')).toBe('secondary')
    expect(screen.getByRole('region', { name: 'Settings' }).textContent).toContain(
      "This person's settings as they stand."
    )
  })

  it('gives the reason only for a forced setting that has one', () => {
    render(
      <PersonSettings
        holder="u2"
        settings={[setting('days', 30, 'forced'), setting('label', 'x', 'own', 'Left over.')]}
        mayForce={false}
      />
    )

    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'daysForcedAbout days30',
      'labelTheir choiceAbout labelx',
    ])
  })

  it('forces a switch with a reason, typed as the setting is', async () => {
    const fetchMock = answering(200)
    render(<PersonSettings holder="u2" settings={[setting('two_factor', false)]} mayForce />)

    await userEvent.click(screen.getByRole('button', { name: 'Force' }))
    const form = screen.getByRole('region', { name: 'Force two_factor' })
    expect(within(form).getByLabelText('Value')).toHaveProperty('value', 'false')
    expect(
      within(form)
        .getAllByRole('option')
        .map((option) => option.textContent)
    ).toEqual(['Yes', 'No'])
    await userEvent.selectOptions(screen.getByLabelText('Value'), 'Yes')
    await userEvent.type(screen.getByLabelText('Reason, shown to them (40 characters at least)'), 'Required here.')
    await userEvent.click(screen.getAllByRole('button', { name: 'Force' }).at(-1)!)

    expect(await body(fetchMock)).toEqual([
      '/v0/feature-settings/force/',
      { holder: 'u2', name: 'two_factor', value: true, reason: 'Required here.' },
    ])
    expect(toast.success).toHaveBeenCalledWith('Done.')
    expect(refresh).toHaveBeenCalled()
  })

  it('forces a number as a number, and text as text', async () => {
    const fetchMock = answering(200, 200)
    render(<PersonSettings holder="u2" settings={[setting('days', 30), setting('label', 'x')]} mayForce />)

    await userEvent.click(screen.getAllByRole('button', { name: 'Force' })[0])
    expect((screen.getByLabelText('Value') as HTMLInputElement).type).toBe('number')
    await userEvent.clear(screen.getByLabelText('Value'))
    await userEvent.type(screen.getByLabelText('Value'), '45')
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Force days' })).getByRole('button', { name: 'Force' })
    )
    expect((await body(fetchMock))[1].value).toBe(45)

    await userEvent.click(screen.getAllByRole('button', { name: 'Force' })[1])
    expect((screen.getByLabelText('Value') as HTMLInputElement).type).toBe('text')
  })

  it('keeps two forms open at once apart, each label naming its own field', async () => {
    render(<PersonSettings holder="u2" settings={[setting('days', 30), setting('label', 'x')]} mayForce />)

    await userEvent.click(screen.getAllByRole('button', { name: 'Force' })[1])
    await userEvent.click(screen.getAllByRole('button', { name: 'Force' })[0])

    const values = screen.getAllByLabelText('Value') as HTMLInputElement[]
    expect(values.map((field) => field.value)).toEqual(['30', 'x'])
    expect(screen.getAllByLabelText('Reason, shown to them (40 characters at least)')).toHaveLength(2)
  })

  it('says No for a switch that is off', () => {
    render(<PersonSettings holder="u2" settings={[setting('two_factor', false)]} mayForce={false} />)

    expect(screen.getByRole('listitem').textContent).toBe('two_factorDefaultAbout two_factorNo')
  })

  it('releases a forced setting, and says so in its own words when that fails', async () => {
    const fetchMock = answering(200)
    const { unmount } = render(
      <PersonSettings holder="u2" settings={[setting('two_factor', true, 'forced', 'x')]} mayForce />
    )

    await userEvent.click(screen.getByRole('button', { name: 'Release' }))

    expect(await body(fetchMock)).toEqual(['/v0/feature-settings/release/', { holder: 'u2', name: 'two_factor' }])
    expect(toast.success).toHaveBeenCalledWith('Done.')
    expect(refresh).toHaveBeenCalled()
    unmount()

    answering(500)
    render(<PersonSettings holder="u2" settings={[setting('two_factor', true, 'forced', 'x')]} mayForce />)
    await userEvent.click(screen.getByRole('button', { name: 'Release' }))
    expect(toast.error).toHaveBeenCalledWith("That didn't work - try again.")
  })

  it('says so in its own words when a force fails', async () => {
    answering(500)
    render(<PersonSettings holder="u2" settings={[setting('days', 30)]} mayForce />)

    await userEvent.click(screen.getByRole('button', { name: 'Force' }))
    await userEvent.click(screen.getAllByRole('button', { name: 'Force' }).at(-1)!)

    expect(toast.error).toHaveBeenCalledWith("That didn't work - try again.")
  })
})

describe('PersonSettings on the way back from proving who is acting', () => {
  it('forces the setting as it was asked', () =>
    afterProving(async (sent) => {
      const asked = { holder: 'u2', name: 'two_factor', value: true, reason: 'Policy' }
      returningFrom('feature-settings:force', asked, '/people/u2')
      render(<PersonSettings holder="u2" settings={[setting('two_factor', false)]} mayForce />)

      expect(await (await sent('POST', '/v0/feature-settings/force/')).json()).toEqual(asked)
    }))

  it('releases the setting it was asked for', () =>
    afterProving(async (sent) => {
      returningFrom('feature-settings:release', { holder: 'u2', name: 'two_factor' }, '/people/u2')
      render(<PersonSettings holder="u2" settings={[setting('two_factor', true, 'staff')]} mayForce />)

      expect(await (await sent('POST', '/v0/feature-settings/release/')).json()).toEqual({
        holder: 'u2',
        name: 'two_factor',
      })
    }))
})
