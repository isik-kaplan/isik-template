import { LastExport } from '@/components/app-admin/LastExport'
import { PeopleExport, periodsOf } from '@/components/app-admin/PeopleExport'

import PeopleExportsPage from '@/app/admin/people/exports/page'
import PeoplePage from '@/app/admin/people/page'
import { i18next } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { mayExportPeople } from '@/lib/access'
import { type ColumnGroup, askedFor, chosenIn, fieldsOf, numberedIn } from '@/lib/peopleExport'

import { PINGED } from '../../support/backend'
import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const EXPORT = 'users:export:people'
const DAY = 86400
const ENDED = '2026-12-01T12:00:00Z'
const t = i18next.t.bind(i18next) as Translate
const GROUPS = [
  {
    label: 'Person',
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email' },
    ],
  },
  {
    label: 'Labels',
    columns: [
      {
        key: 'labellings',
        label: 'Label',
        layouts: ['joined', 'numbered'],
        fields: [
          { key: 'labellings.name', label: 'label name' },
          { key: 'labellings.added_by', label: 'added by' },
        ],
      },
    ],
  },
  {
    label: 'Notes',
    columns: [{ key: 'notes', label: 'Note', layouts: ['joined'], fields: [{ key: 'notes.text', label: 'text' }] }],
  },
] as unknown as ColumnGroup[]
const KEYS = ['name', 'email', 'labellings.name', 'labellings.added_by', 'notes.text']
const LABELS: Record<string, string> = {
  name: 'Name',
  email: 'Email',
  'labellings.name': 'label name',
  'labellings.added_by': 'added by',
  'notes.text': 'text',
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

describe('what an export holds', () => {
  test.prop([fc.subarray([...KEYS, 'gone']), fc.subarray(['labellings', 'notes', 'gone']), fc.boolean()])(
    'is taken up again as far as it is still offered, numbering only what is ticked',
    (columns, numbered, given) => {
      expect(GROUPS.flatMap(fieldsOf).map(({ key }) => key)).toEqual(KEYS)
      expect(GROUPS.flatMap(numberedIn)).toEqual(['labellings'])
      const kept = columns.filter((key) => key !== 'gone')
      const again = chosenIn(given ? { columns, numbered } : null, GROUPS)
      if (!given || kept.length === 0) {
        expect(again).toBeNull()
        return
      }
      expect(again!.columns).toEqual(kept)
      const ticked = kept.some((key) => key.startsWith('labellings.'))
      expect(askedFor(again!).numbered).toEqual(ticked && numbered.includes('labellings') ? ['labellings'] : [])
    }
  )

  const days = fc.constantFrom(null, DAY, 7 * DAY, 14 * DAY, 30 * DAY)
  test.prop([days, days, fc.boolean(), fc.constantFrom<number | 'forever'>(3 * DAY, 7 * DAY, 'forever')], {
    examples: [
      [null, null, true, 'forever'],
      [DAY, 30 * DAY, false, 7 * DAY],
    ],
  })('is kept no shorter or longer than the code allows', (least, most, forever_allowed, effective) => {
    const periods = periodsOf({ least, most, forever_allowed, effective, code: effective } as never)
    expect(periods).toContain(effective)
    for (const each of periods.filter((period) => period !== effective)) {
      if (each === 'forever') expect(forever_allowed).toBe(true)
      else expect(each >= (least ?? 0) && each <= (most ?? Infinity)).toBe(true)
    }
    const lengths = periods.map((each) => (each === 'forever' ? Infinity : each))
    expect(lengths).toEqual([...new Set(lengths)].sort((one, other) => one - other))
  })
})

describe('exporting people', () => {
  const FEW = { effective: 7 * DAY, code: 7 * DAY, least: 7 * DAY, most: 7 * DAY, forever_allowed: false }
  const ANY = { ...FEW, least: null, most: null, forever_allowed: true }
  const read = fc.constantFrom('answered' as const, 'refused' as const, 'unreachable' as const)

  test.prop([fc.shuffledSubarray(KEYS, { minLength: 1 }), fc.boolean(), read, fc.boolean(), fc.boolean()], {
    examples: [
      [KEYS, true, 'answered', true, true],
      [['email'], true, 'refused', false, false],
      [['labellings.name'], false, 'unreachable', true, true],
    ],
  })('sends what was ticked, in the order it was', async (ticked, numbered, preview, choice, works) => {
    freshDom()
    navigation.refresh.mockClear()
    toast.error.mockClear()
    const sent: Request[] = []
    const previews: URL[] = []
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.method === 'POST') {
        sent.push(request)
        return works ? json(201, { id: 'r1' }) : json(400, { detail: 'No.', code: 'no' })
      }
      previews.push(new URL(request.url))
      if (preview === 'unreachable') throw new TypeError('fetch failed')
      return preview === 'answered' ? json(200, { header: ['H'], rows: [['cell']], total: 2 }) : json(503, {})
    })
    render(
      <PeopleExport groups={GROUPS} filters="labels=a&labels=b" keep={(choice ? ANY : FEW) as never} last={null} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    const form = within(screen.getByRole('region', { name: 'Export people' }))
    for (const group of GROUPS) {
      const inIt = ticked.filter((key) => fieldsOf(group).some((field) => field.key === key))
      fireEvent.click(form.getByRole('button', { name: group.label }))
      const picker = within(await screen.findByRole('dialog', { name: group.label }))
      expect(picker.queryAllByRole('radio').length).toBe(group.label === 'Labels' ? 2 : 0)
      if (numbered && group.label === 'Labels') fireEvent.click(picker.getByRole('radio', { name: 'Numbered columns' }))
      for (const { key } of fieldsOf(group)) {
        const box = picker.getByRole('checkbox', { name: LABELS[key] })
        // Every box twice where it isn't wanted: unticked, it is as if never ticked.
        fireEvent.click(box)
        if (!inIt.includes(key)) fireEvent.click(box)
      }
      if (numbered && group.label === 'Labels') {
        fireEvent.click(picker.getByRole('radio', { name: 'All in one column' }))
        fireEvent.click(picker.getByRole('radio', { name: 'Numbered columns' }))
      }
      fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
    }
    const columns = KEYS.filter((key) => ticked.includes(key))
    const laid = numbered && columns.some((key) => key.startsWith('labellings.')) ? ['labellings'] : []
    const shows = preview === 'answered'
    await waitFor(() => {
      expect(previews.at(-1)!.searchParams.getAll('tabular_columns')).toEqual(columns)
      expect(form.queryByRole('table') !== null).toBe(shows)
    })
    expect(previews.at(-1)!.searchParams.getAll('tabular_numbered')).toEqual(laid)
    expect(previews.at(-1)!.searchParams.getAll('labels')).toEqual(['a', 'b'])

    const picker = form.queryByRole('combobox', { name: 'Delete the file' })
    expect(picker !== null).toBe(choice)
    if (picker) fireEvent.change(picker, { target: { value: 'forever' } })
    expect(form.queryByText(/stays in a file that is kept/) !== null).toBe(choice)
    fireEvent.click(form.getByRole('button', { name: shows ? 'Export 2 people' : 'Export' }))
    await waitFor(() => expect(navigation.refresh.mock.calls.length + toast.error.mock.calls.length).toBe(1))
    expect(await sent[0].json()).toEqual({
      task: 'people.export',
      kwargs: { columns, numbered: laid, filters: 'labels=a&labels=b' },
      keep_files_for: choice ? 'forever' : 7 * DAY,
    })
    expect(navigation.refresh.mock.calls.length).toBe(works ? 1 : 0)
  })

  const run = fc.record({
    ...Object.fromEntries(Object.entries(PINGED).map(([name, value]) => [name, fc.constant(value)])),
    id: fc.uuid(),
    may: fc.subarray(['cancel', 'download']),
    person_name: fc.constantFrom('', 'Ada Lovelace'),
    result: fc.constantFrom(null, { rows: 1204 }),
    has_file: fc.boolean(),
    file_expires_at: fc.constantFrom(null, ENDED),
    queued_at: fc.constantFrom(null, ENDED),
    finished_at: fc.constantFrom(null, ENDED),
    input: fc.constantFrom({}, { columns: ['email'], numbered: [] }),
  }) as unknown as fc.Arbitrary<typeof PINGED>
  const READY = {
    ...PINGED,
    finished_at: ENDED,
    file_expires_at: ENDED,
    result: { rows: 1204 },
    input: { columns: ['email'], numbered: [] },
  } as unknown as typeof PINGED
  const GONE = {
    ...READY,
    id: 'r2',
    may: [],
    person_name: '',
    has_file: false,
    queued_at: null,
  } as unknown as typeof PINGED
  const KEPT = { ...READY, id: 'r3', file_expires_at: null, may: [] } as unknown as typeof PINGED

  test.prop([run], { examples: [[PINGED], [READY], [GONE]] })(
    'shows how far the last one is, then its file, and nothing once that is gone',
    (one) => {
      freshDom()
      render(<LastExport run={one as never} file="http://files.test/r1" t={t} />)
      const going = one.finished_at === null
      const file = one.may.includes('download')
      expect(screen.queryByRole('status') !== null).toBe(going || file)
      expect(screen.queryByRole('button', { name: 'Stop' }) !== null).toBe(
        (going || file) && one.may.includes('cancel')
      )
      expect(screen.queryByText('Download the file') !== null).toBe(file)
    }
  )

  async function open(page: (props: never) => unknown, permissions: string[], runs: unknown, on: boolean) {
    freshDom()
    requestHeaders.value = new Headers({ host: 'admin.test-project.test', cookie: 'sessionid=abc' })
    requestCookies.value = { sessionid: 'abc' }
    const me = { id: 'u1', email: 'a@a.aa', is_staff: true, is_superuser: false, permissions, language: 'en' }
    vi.stubGlobal('fetch', async (input: Request) => {
      const { pathname } = new URL(input.url)
      if (pathname === '/v0/users/columns/') return on ? json(200, { groups: GROUPS }) : json(403, {})
      if (pathname === '/v0/tasks/people.export/') return json(200, { keep_files_for: ANY })
      if (pathname === '/v0/task-runs/') return runs ? json(200, { results: runs, total_pages: 1 }) : json(503, {})
      return json(200, pathname === '/v0/users/me/' ? me : { results: [], total_pages: 0, count: 0 })
    })
    const props = { searchParams: Promise.resolve({}) }
    try {
      render(<>{(await resolveServerTree((await page(props as never)) as React.ReactNode)) as React.ReactNode}</>)
      return true
    } catch (error) {
      if ((error as Error).message !== 'NEXT_NOT_FOUND') throw error
      return false
    }
  }

  test.prop(
    [fc.option(fc.array(run, { maxLength: 3 }), { nil: undefined }), fc.constantFrom('export', 'see', 'none')],
    {
      examples: [
        [[READY, GONE, KEPT, PINGED], 'export'],
        [undefined, 'see'],
        [[], 'export'],
        [[READY], 'none'],
      ],
    }
  )('lists every one there was to whoever may export or see what ran', async (runs, who) => {
    const permissions = { export: [EXPORT], see: ['tasks:view:task_run'], none: [] }[who]!
    expect(await open(PeopleExportsPage, permissions, runs, true)).toBe(who !== 'none')
    if (who === 'none') return
    const rows = screen.queryAllByRole('row').slice(1)
    expect(rows).toHaveLength(runs?.length ?? 0)
    rows.forEach((row, at) => {
      expect(row.textContent).toContain(runs![at].person_name || 'Nobody')
      expect(row.textContent!.includes('1,204')).toBe(runs![at].result !== null)
      expect(within(row).queryByText('Download the file') !== null).toBe(runs![at].may.includes('download'))
      expect(within(row).queryByText('Stop') !== null).toBe(runs![at].may.includes('cancel'))
    })
    expect(screen.queryByText('Nobody has exported people yet.') !== null).toBe(!runs?.length)
  })

  test.prop([fc.option(run, { nil: undefined }), fc.boolean(), fc.boolean()], {
    examples: [
      [READY, true, true],
      [undefined, true, true],
      [READY, true, false],
      [READY, false, true],
    ],
  })('is on the People page for whoever may, while it is on', async (last, may, on) => {
    expect(mayExportPeople({ is_staff: true, is_superuser: false, permissions: may ? [EXPORT] : [] } as never)).toBe(
      may
    )
    expect(await open(PeoplePage, may ? [EXPORT] : [], last ? [last] : undefined, on)).toBe(true)
    const start = screen.queryByRole('button', { name: 'Export' })
    expect(start !== null).toBe(may && on)
    if (!start) return
    fireEvent.click(start)
    const again = screen.queryByRole('button', { name: 'Same as last time' })
    expect(again !== null).toBe(!!last && 'columns' in last.input)
    if (!again) return
    fireEvent.click(again)
    expect(screen.getByRole('button', { name: /^Person/ }).textContent).toBe('Person1')
  })
})
