import { FeatureChangesForm } from '@/components/app-admin/FeatureChangesForm'

import { freshDom } from '../../support/dom'
import { calls, navigation, toast } from '../../support/requests'
import { test } from '@fast-check/vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const COLUMNS = [
  { name: 'seats', label: 'seats', kind: 'integer', combine: 'max', baseline: 3 },
  { name: 'priority', label: 'priority', kind: 'boolean', combine: 'any', baseline: false },
  { name: 'formats', label: 'formats', kind: 'list', combine: 'union', baseline: ['pdf'] },
] as const
type Name = (typeof COLUMNS)[number]['name']

const saved = {
  seats: fc.integer({ min: 0, max: 99 }),
  priority: fc.boolean(),
  formats: fc.constantFrom(['pdf'], ['csv', 'pdf'], []),
}
const typed = {
  seats: fc.constantFrom('3', '7', 'x'),
  priority: fc.boolean(),
  formats: fc.constantFrom('pdf', 'csv, pdf', ' , xml'),
}
// Each column starts set or not, and is then left, cleared, or given a value.
const column = <N extends Name>(name: N) =>
  fc.record({
    from: fc.option(saved[name] as fc.Arbitrary<unknown>, { nil: undefined }),
    edit: fc.oneof(fc.constant('keep' as const), fc.constant('clear' as const), typed[name] as fc.Arbitrary<unknown>),
  })
const draw = fc.record({
  baseline: fc.boolean(),
  offered: fc.boolean(),
  flip: fc.boolean(),
  adds: fc.boolean(),
  mayChange: fc.boolean(),
  ok: fc.boolean(),
  seats: column('seats'),
  priority: column('priority'),
  formats: column('formats'),
})
type Drawn = typeof draw extends fc.Arbitrary<infer T> ? T : never

function shown(name: Name, value: unknown) {
  if (value === undefined || name === 'priority') return value
  return name === 'formats' ? (value as string[]).join(', ') : String(value)
}
const inherited = (name: Name) => shown(name, COLUMNS.find((each) => each.name === name)!.baseline)

function after(name: Name, d: Drawn): unknown {
  const { from, edit } = d[name]
  if (edit === 'keep') return shown(name, from)
  if (edit === 'clear') return undefined
  return edit
}

function sentFor(name: Name, value: unknown): unknown {
  if (value === undefined) return null
  if (name === 'formats')
    return String(value)
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  return value
}

/** What the form should send, worked out apart from it: only columns whose shown value moved, and the offer if flipped. */
function expected(d: Drawn) {
  const changed: Record<string, unknown> = {}
  for (const { name } of COLUMNS) {
    const now = after(name, d)
    if (now !== shown(name, d[name].from)) changed[name] = sentFor(name, now)
  }
  const flipped = !d.baseline && d.flip
  return {
    feature: d.baseline ? null : 'pro',
    ...(flipped ? { offered: !d.offered } : {}),
    effects: Object.keys(changed).length ? { 'billing.seats': changed } : {},
  }
}

function edit(name: Name, d: Drawn) {
  const { from, edit: to } = d[name]
  const label = COLUMNS.find((each) => each.name === name)!.label
  const setBox = screen.getByRole('checkbox', {
    name: `${label}: ${d.adds ? "Add to everyone's value" : 'Use a different value'}`,
  })
  if (to === 'keep') return
  if (to === 'clear') {
    if (from !== undefined) fireEvent.click(setBox)
    return
  }
  if (from === undefined) fireEvent.click(setBox)
  const current = from === undefined ? inherited(name) : shown(name, from)
  if (name === 'priority') {
    if (to !== current) fireEvent.click(screen.getByRole('checkbox', { name: 'priority: on' }))
  } else {
    fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value: to } })
  }
}

describe("what a feature changes, and the baseline's values", () => {
  test.prop([draw], {
    examples: [
      // Every column moved and the offer flipped, saved and refused.
      [
        {
          baseline: false,
          offered: false,
          flip: true,
          adds: false,
          mayChange: true,
          ok: true,
          seats: { from: 3, edit: 'clear' },
          priority: { from: undefined, edit: true },
          formats: { from: ['pdf'], edit: 'csv, pdf' },
        },
      ],
      [
        {
          baseline: true,
          offered: false,
          flip: false,
          adds: true,
          mayChange: true,
          ok: false,
          seats: { from: undefined, edit: '7' },
          priority: { from: true, edit: 'keep' },
          formats: { from: undefined, edit: ' , xml' },
        },
      ],
    ],
  })('sends exactly what moved, and says how saving went', async (d) => {
    freshDom()
    navigation.refresh.mockClear()
    toast.success.mockClear()
    toast.error.mockClear()
    const sent = vi.fn(async () => new Response(d.ok ? '{}' : '{"detail": "No."}', { status: d.ok ? 200 : 400 }))
    vi.stubGlobal('fetch', sent)
    const sets = Object.fromEntries(
      COLUMNS.filter(({ name }) => d[name].from !== undefined).map(({ name }) => [name, d[name].from])
    )
    const changes = {
      feature: d.baseline ? null : 'pro',
      offered: d.baseline ? null : d.offered,
      adds: d.adds,
      effects: [{ key: 'billing.seats', label: 'seats', columns: [...COLUMNS], sets }],
    }
    render(<FeatureChangesForm changes={changes as never} mayChange={d.mayChange} />)

    expect(screen.queryByRole('checkbox', { name: 'Offered' }) === null).toBe(d.baseline)
    if (!d.mayChange) {
      expect(screen.queryByRole('button', { name: 'Save' })).toBeNull()
      expect(screen.getAllByRole('checkbox').every((box) => (box as HTMLInputElement).disabled)).toBe(true)
      return
    }
    if (!d.baseline && d.flip) fireEvent.click(screen.getByRole('checkbox', { name: 'Offered' }))
    for (const { name } of COLUMNS) edit(name, d)
    const body = expected(d)
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    const nothing = !('offered' in body) && Object.keys(body.effects).length === 0
    expect(save.disabled).toBe(nothing)
    if (nothing) return

    fireEvent.click(save)
    await vi.waitFor(() => expect(sent).toHaveBeenCalled())
    const request = calls(sent)[0][0] as Request
    expect([new URL(request.url).pathname, request.headers.has('Idempotency-Key')]).toEqual([
      '/v0/feature-changes/change/',
      true,
    ])
    expect(JSON.parse(await request.text())).toEqual(body)
    await vi.waitFor(() => expect(d.ok ? toast.success : toast.error).toHaveBeenCalled())
    expect(navigation.refresh).toHaveBeenCalledTimes(d.ok ? 1 : 0)
  })

  test.prop([fc.boolean()])('says when no effect is declared', (mayChange) => {
    freshDom()
    const none = { feature: 'pro', offered: false, adds: false, effects: [] }
    render(<FeatureChangesForm changes={none as never} mayChange={mayChange} />)
    expect(screen.getByText('No effects are declared, so holding it changes no values.')).toBeTruthy()
  })
})
