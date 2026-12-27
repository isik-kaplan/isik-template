import { PeopleExport, periodsOf } from '@/components/app-admin/PeopleExport'

import type { ColumnGroup } from '@/lib/peopleExport'

import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
const router = { refresh: vi.fn(), push: vi.fn() }
vi.mock('next/navigation', () => ({ useRouter: () => router }))

type Props = Parameters<typeof PeopleExport>[0]

const DAY = 86400
const GROUPS = [
  { label: 'Person', columns: [{ key: 'email', label: 'Email' }] },
  {
    label: 'Labels',
    columns: [
      {
        key: 'labellings',
        label: 'Label',
        layouts: ['joined', 'numbered'],
        fields: [{ key: 'labellings.name', label: 'name' }],
      },
    ],
  },
] as unknown as ColumnGroup[]
const KEEP = { effective: 7 * DAY, code: 7 * DAY, least: DAY, most: null, forever_allowed: true } as Props['keep']

/** Answers the preview with these rows, and a start with this status. */
function answering(status = 201, previews = 200) {
  const sent = vi.fn(async (request: Request) =>
    request.method === 'GET'
      ? new Response(JSON.stringify({ header: ['Email'], rows: [['ada@example.test']], total: 1204 }), {
          status: previews,
        })
      : new Response('{"id": "r1"}', { status })
  )
  globalThis.fetch = sent as unknown as typeof fetch
  return sent
}

async function opened(more: Partial<Props> = {}) {
  render(<PeopleExport groups={GROUPS} filters="is_staff=true&labels=a&labels=b" keep={KEEP} last={null} {...more} />)
  await userEvent.click(screen.getByRole('button', { name: 'Export' }))
  return within(screen.getByRole('region', { name: 'Export people' }))
}

async function tick(group: string, name: string) {
  await userEvent.click(screen.getByRole('button', { name: new RegExp(`^${group}`) }))
  await userEvent.click(await screen.findByRole('checkbox', { name }))
}

describe('PeopleExport', () => {
  const originalFetch = globalThis.fetch
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('offers what the code allows, shortest first, with its own among them', () => {
    expect(periodsOf(KEEP)).toEqual([DAY, 7 * DAY, 30 * DAY, 'forever'])
    expect(periodsOf({ ...KEEP, effective: 14 * DAY, least: 7 * DAY, most: 14 * DAY, forever_allowed: false })).toEqual(
      [7 * DAY, 14 * DAY]
    )
    expect(periodsOf({ ...KEEP, effective: 14 * DAY, most: 30 * DAY })).toEqual([
      DAY,
      7 * DAY,
      14 * DAY,
      30 * DAY,
      'forever',
    ])
    expect(periodsOf({ ...KEEP, least: null, effective: 'forever' })).toEqual([DAY, 7 * DAY, 30 * DAY, 'forever'])
  })

  it('asks for nothing until something is ticked', async () => {
    const sent = answering()
    const form = await opened()
    expect((form.getByRole('button', { name: 'Export' }) as HTMLButtonElement).disabled).toBe(true)
    expect(form.queryByRole('table')).toBeNull()
    expect(form.getByText(/^Everybody the filters find, on every page/)).toBeTruthy()
    const lengths = form.getByRole('combobox', { name: 'Delete the file' }) as HTMLSelectElement
    expect([...lengths.options].map((option) => option.text)).toEqual([
      'After 1 day',
      'After 7 days',
      'After 30 days',
      'Never',
    ])
    expect(form.queryByText(/stays in a file that is kept/)).toBeNull()
    expect(sent).not.toHaveBeenCalled()
  })

  it('shows the first rows of what was ticked, by the filters of the page', async () => {
    const sent = answering()
    const form = await opened()
    await tick('Person', 'Email')

    expect(await form.findByRole('columnheader', { name: 'Email' })).toBeTruthy()
    expect(form.getByRole('cell', { name: 'ada@example.test' })).toBeTruthy()
    const { pathname, searchParams } = new URL(sent.mock.calls[0][0].url)
    expect(pathname).toBe('/v0/users/preview/')
    expect([...searchParams]).toEqual([
      ['is_staff', 'true'],
      ['labels', 'a'],
      ['labels', 'b'],
      ['tabular_columns', 'email'],
      ['tabular_rows', '5'],
    ])
    expect(form.getByRole('button', { name: 'Export 1,204 people' })).toBeTruthy()
  })

  it('starts it with what was picked, closes and reads the page again', async () => {
    const sent = answering()
    const form = await opened()
    await tick('Labels', 'name')
    await userEvent.click(screen.getByRole('radio', { name: 'Numbered columns' }))
    await userEvent.keyboard('{Escape}')
    await userEvent.selectOptions(form.getByRole('combobox', { name: 'Delete the file' }), 'Never')
    expect(form.getByText('Somebody who deletes their account stays in a file that is kept.')).toBeTruthy()
    await userEvent.click(await form.findByRole('button', { name: 'Export 1,204 people' }))

    const started = sent.mock.calls.map(([request]) => request).find((request) => request.method === 'POST')!
    expect(new URL(started.url).pathname).toBe('/v0/task-runs/')
    expect(await started.json()).toEqual({
      task: 'people.export',
      kwargs: {
        columns: ['labellings.name'],
        numbered: ['labellings'],
        filters: 'is_staff=true&labels=a&labels=b',
      },
      keep_files_for: 'forever',
    })
    expect(toast.success).toHaveBeenCalledWith('The file is being made.')
    expect(screen.queryByRole('region', { name: 'Export people' })).toBeNull()
    expect(router.refresh).toHaveBeenCalledOnce()
  })

  it('takes up what the last one held', async () => {
    answering()
    const form = await opened({ last: { columns: ['email'], numbered: [] } })
    await userEvent.click(form.getByRole('button', { name: 'Same as last time' }))
    expect(await form.findByRole('columnheader', { name: 'Email' })).toBeTruthy()
  })

  it('has nothing to pick where only one length is allowed', async () => {
    const form = await opened({ keep: { ...KEEP, least: 7 * DAY, most: 7 * DAY, forever_allowed: false } })
    expect(form.queryByRole('combobox')).toBeNull()
  })

  it('drops the rows it showed once new ones cannot be reached', async () => {
    const sent = answering()
    const form = await opened()
    await tick('Person', 'Email')
    expect(await form.findByRole('table')).toBeTruthy()
    sent.mockRejectedValue(new TypeError('offline'))
    await userEvent.keyboard('{Escape}')
    await tick('Labels', 'name')
    await waitFor(() => expect(form.queryByRole('table')).toBeNull())
  })

  it.each(['answered', 'failed'])('takes no late word on what was ticked before, %s', async (how) => {
    const form = await opened()
    const late = Promise.withResolvers<Response>()
    const rows = (name: string) => new Response(JSON.stringify({ header: [name], rows: [], total: 2 }))
    globalThis.fetch = vi.fn().mockReturnValueOnce(late.promise).mockResolvedValue(rows('New')) as typeof fetch
    await tick('Person', 'Email')
    await userEvent.keyboard('{Escape}')
    await tick('Labels', 'name')
    expect(await form.findByRole('columnheader', { name: 'New' })).toBeTruthy()

    if (how === 'answered') late.resolve(rows('Old'))
    else late.reject(new TypeError('offline'))
    await new Promise((done) => setTimeout(done, 20))

    expect(form.getByRole('columnheader').textContent).toBe('New')
  })

  it('can still export where the first rows could not be read', async () => {
    const sent = answering(500, 500)
    const form = await opened()
    await tick('Person', 'Email')
    await waitFor(() => expect(sent).toHaveBeenCalled())
    await userEvent.keyboard('{Escape}')
    expect(form.queryByRole('table')).toBeNull()

    await userEvent.click(form.getByRole('button', { name: 'Export' }))

    expect(toast.error).toHaveBeenCalledWith("The export wasn't started - try again.")
    expect(router.refresh).not.toHaveBeenCalled()
  })
})
