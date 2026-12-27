import { RunAgainButton } from '@/components/app-admin/RunAgainButton'
import { StartTaskForm, valueOf } from '@/components/app-admin/StartTaskForm'
import { TaskSettingsForm } from '@/components/app-admin/TaskSettingsForm'
import { StopRunButton } from '@/components/app/StopRunButton'

import TaskRunPage from '@/app/admin/task-runs/[id]/page'
import TaskRunsPage from '@/app/admin/task-runs/page'
import TaskPage from '@/app/admin/tasks/[name]/page'
import TasksPage from '@/app/admin/tasks/page'
import { i18next } from '@/i18n/client'
import type { Translate } from '@/i18n/config'
import { maySeeTaskRuns } from '@/lib/access'
import { RUN_STATES, STARTED_FROM, isUnfinished, logLabel, periodLabel, runState, startedFrom } from '@/lib/taskRuns'

import { PING, PINGED } from '../../support/backend'
import { freshDom } from '../../support/dom'
import { navigation, requestCookies, requestHeaders, toast } from '../../support/requests'
import { resolveServerTree } from '../../support/serverTree'
import { test } from '@fast-check/vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

const SEE = 'tasks:view:task_run'
const DAY = 86400
const NOON = '2026-12-01T12:00:00Z'
const LOGS = ['always', 'when_useful', 'failures', 'never'] as const
const t = i18next.t.bind(i18next) as Translate

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

const run = fc
  .record({
    id: fc.uuid(),
    task_name: fc.constantFrom('ping', 'gone.task'),
    task_id: fc.constant('t1'),
    parent_task_id: fc.constant(null),
    parent_id: fc.constantFrom(null, 'r0'),
    may: fc.subarray(['cancel', 'run_again', 'download']),
    state: fc.constantFrom(...RUN_STATES),
    via: fc.constantFrom(...STARTED_FROM, 'a robot'),
    schedule: fc.constant(null),
    person_id: fc.constantFrom(null, 'p1'),
    impersonator_id: fc.constantFrom(null, 's1'),
    impersonator_name: fc.constant('Sam Support'),
    input: fc.constant({ week: 52 }),
    input_hidden: fc.boolean(),
    result: fc.constantFrom(null, { sent: 3 }),
    error: fc.constantFrom('', 'Boom'),
    attempts: fc.integer({ min: 0, max: 3 }),
    progress_done: fc.constantFrom(null, 1),
    progress_total: fc.constantFrom(null, 2),
    progress_note: fc.constantFrom('', 'half way'),
    cancel_asked_at: fc.constantFrom(null, NOON),
    has_file: fc.boolean(),
    file_expires_at: fc.constantFrom(null, NOON),
    queued_at: fc.constantFrom(null, NOON),
    started_at: fc.constantFrom(null, NOON),
    finished_at: fc.constantFrom(null, NOON),
    // The name goes with the person, when nobody started it or their account is erased.
  })
  .map((drawn) => ({ ...drawn, person_name: drawn.person_id ? 'Ada Lovelace' : '' }))
type Run = typeof run extends fc.Arbitrary<infer Drawn> ? Drawn : never
// Everything a run can hold, and next to nothing.
const FULL = {
  ...PINGED,
  parent_id: 'r0',
  impersonator_id: 's1',
  impersonator_name: 'Sam Support',
  input: { week: 52 },
  result: { sent: 3 },
  error: 'Boom',
  attempts: 3,
  progress_note: 'half way',
  cancel_asked_at: NOON,
  file_expires_at: NOON,
  finished_at: NOON,
} as unknown as Run
const WAITING = { ...FULL, finished_at: null, file_expires_at: null } as Run
const BARE = {
  ...FULL,
  id: 'r2',
  task_name: 'gone.task',
  parent_id: null,
  may: [],
  person_id: null,
  person_name: '',
  impersonator_id: null,
  input_hidden: true,
  result: null,
  error: '',
  attempts: 1,
  progress_done: null,
  progress_note: '',
  has_file: false,
  queued_at: null,
  started_at: null,
  finished_at: null,
} as Run

const period = fc.record({
  effective: fc.constantFrom<number | 'forever'>('forever', DAY, 7 * DAY),
  code: fc.constantFrom<number | 'forever'>('forever', 7 * DAY),
  least: fc.constantFrom(null, DAY),
  most: fc.constantFrom(null, 30 * DAY),
  forever_allowed: fc.boolean(),
})
const SOON = { effective: DAY, code: 7 * DAY, least: DAY, most: 30 * DAY, forever_allowed: false }

type Answers = { runs?: Run[]; one?: Run; task?: object; tasks?: object[]; person?: object }

/** Opens a page as `permissions` would, everything the answers leave out being unreachable. */
async function open(page: (props: never) => unknown, props: object, permissions: string[], given: Answers) {
  freshDom()
  requestHeaders.value = new Headers({ host: 'admin.test-project.test', cookie: 'sessionid=abc' })
  requestCookies.value = { sessionid: 'abc' }
  const me = { id: 'u1', email: 'a@a.aa', is_staff: true, is_superuser: false, permissions, language: 'en' }
  const asked: string[] = []
  vi.stubGlobal('fetch', async (input: Request) => {
    const url = new URL(input.url)
    asked.push(`${url.pathname}${url.search}`)
    const answers: [RegExp, unknown][] = [
      [/^\/v0\/task-runs\/$/, given.runs && { results: given.runs, total_pages: 1 }],
      [/^\/v0\/task-runs\/./, given.one],
      [/^\/v0\/tasks\/$/, given.tasks],
      [/^\/v0\/tasks\/./, given.task],
      [/^\/v0\/users\/me\/$/, me],
      [/^\/v0\/users\/./, given.person],
      [/./, me],
    ]
    const body = answers.find(([pattern]) => pattern.test(url.pathname))![1]
    return body === undefined ? json(503, {}) : json(200, body)
  })
  try {
    render(<>{(await resolveServerTree((await page(props as never)) as React.ReactNode)) as React.ReactNode}</>)
    return asked
  } catch (error) {
    if ((error as Error).message !== 'NEXT_NOT_FOUND') throw error
    return null
  }
}
const inPage = () => within(document.body)
const has = (text: string | RegExp) => inPage().queryAllByText(text).length > 0
const button = (name: string) => screen.queryByRole('button', { name }) !== null
const at = (params: object) => ({ params: Promise.resolve(params) })

describe('what ran', () => {
  test.prop([fc.option(fc.array(run, { maxLength: 3 }), { nil: undefined }), fc.boolean(), fc.boolean()], {
    examples: [
      [[FULL, BARE], true, true],
      [[FULL], true, false],
      [[WAITING], false, true],
      [[], true, true],
      [undefined, true, true],
    ],
  })('is listed to whoever sees it, kept fresh while anything is under way', async (runs, sees, known) => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const answers = { runs, tasks: known ? [PING, { ...PING, name: 'untitled', title: '' }] : undefined }
    const asked = await open(TaskRunsPage, { searchParams: Promise.resolve({}) }, sees ? [SEE] : [], answers)
    expect(asked !== null).toBe(sees)
    if (sees) {
      const rows = screen.queryAllByRole('row').slice(1)
      expect(rows).toHaveLength(runs?.length ?? 0)
      rows.forEach((row, index) => {
        const one = runs![index]
        expect(row.textContent).toContain(runState(one.state, t).label)
        expect(row.textContent).toContain(startedFrom(one.via, t))
        expect(row.textContent).toContain(one.person_name || 'Nobody')
        const title = known && one.task_name === 'ping' ? 'Check the workers' : one.task_name
        expect(within(row).getAllByRole('link')[0].textContent).toBe(title)
      })
      expect(has('Nothing has run yet.')).toBe(!runs?.length)
      navigation.refresh.mockClear()
      act(() => void vi.advanceTimersByTime(3000))
      expect(navigation.refresh.mock.calls.length > 0).toBe((runs ?? []).some(isUnfinished))
      // Nobody is looking, so there is nobody to read it for.
      navigation.refresh.mockClear()
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      act(() => void vi.advanceTimersByTime(3000))
      expect(navigation.refresh).not.toHaveBeenCalled()
      hidden.mockRestore()
    }
    vi.useRealTimers()
  })

  test.prop([fc.constantFrom('task', 'state', 'via', 'queued_from')])(
    'is narrowed by what the address asks for, and names whoever it asks about',
    async (name) => {
      const value = { task: 'ping', state: 'failed', via: 'app', queued_from: '2026-12-01' }[name]!
      const person = { id: 'p1', email: 'ada@a.aa', first_name: 'Ada', last_name: 'Lovelace', username: 'ada' }
      const searchParams = Promise.resolve({ [name]: value, person: 'p1' })
      const asked = await open(TaskRunsPage, { searchParams }, [SEE], { runs: [], tasks: [PING], person })
      expect(asked!.some((url) => url.startsWith('/v0/task-runs/?') && url.includes(`${name}=${value}`))).toBe(true)
      expect(asked).toContain('/v0/users/p1/')
      expect(has('No runs match these filters.')).toBe(true)
    }
  )

  test.prop([run, fc.option(fc.array(run, { maxLength: 2 }), { nil: undefined }), fc.boolean(), fc.boolean()], {
    examples: [
      [FULL, [BARE], true, true],
      [WAITING, undefined, true, true],
      [BARE, [], true, false],
      [{ ...FULL, via: 'task' }, [], true, true],
      [{ ...BARE, person_id: 'p1', queued_at: NOON, has_file: true, may: [] }, [], true, false],
      [FULL, [], false, true],
    ],
  })('opens with everything known of it, and only what may be done to it', async (one, children, sees, described) => {
    const answers = { one, runs: children, task: described ? PING : undefined }
    const asked = await open(TaskRunPage, at({ id: one.id }), sees ? [SEE] : [], answers)
    expect(asked !== null).toBe(sees)
    if (!sees) return
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(described ? PING.title : one.task_name)
    expect(button('Stop')).toBe(one.may.includes('cancel'))
    expect(button('Run again')).toBe(one.may.includes('run_again'))
    expect(has('Download the file')).toBe(one.has_file && one.may.includes('download'))
    expect(has('Asked to stop. It ends at its next step.')).toBe(isUnfinished(one) && one.cancel_asked_at !== null)
    expect(has('Boom')).toBe(one.error !== '')
    expect(document.body.textContent!.includes('"week"')).toBe(!one.input_hidden)
    expect(document.body.textContent!.includes('"sent"')).toBe(one.result !== null)
    expect(has('Sam Support')).toBe(one.impersonator_id !== null)
    expect(has('Attempts')).toBe(one.attempts > 1)
    expect(has('File kept until')).toBe(one.has_file)
    expect(has('Took')).toBe(one.started_at !== null && one.finished_at !== null)
    expect(has('Tasks it started')).toBe(!!children?.length)
  })

  test.prop([fc.constant(null)])('is not found where there is no such run', async () => {
    expect(await open(TaskRunPage, at({ id: 'r1' }), [SEE], {})).toBeNull()
  })

  test.prop([fc.constantFrom(...STARTED_FROM), fc.constantFrom(...RUN_STATES), fc.constantFrom(...LOGS), fc.string()])(
    'reads in words, and as its own name where a project made one up',
    (via, state, log, own) => {
      for (const said of [startedFrom(via, t), runState(state, t).label, logLabel(log, t)]) {
        expect(said).toMatch(/^[A-Z]/)
        expect(said).not.toContain(':')
      }
      expect(startedFrom(`x ${own}`, t)).toBe(`x ${own}`)
    }
  )

  test.prop([fc.integer({ min: 1, max: 3650 }), fc.constantFrom(1, 60, 3600, DAY)])(
    'is kept for a length that reads as the time it is',
    (amount, unit) => {
      const [count, word] = periodLabel(amount * unit, t, 'en').split(' ')
      const lengths: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: DAY }
      expect(Number(count.replaceAll(',', '')) * lengths[word.replace(/s$/, '')]).toBe(amount * unit)
      expect(word.endsWith('s')).toBe(count !== '1')
    }
  )
})

describe('the tasks', () => {
  const task = fc.record({
    ...Object.fromEntries(Object.entries(PING).map(([name, value]) => [name, fc.constant(value)])),
    title: fc.constantFrom('', 'Check the workers'),
    description: fc.constantFrom('', 'Answers.'),
    declared: fc.boolean(),
    may_start: fc.boolean(),
    may_configure: fc.boolean(),
    files: fc.boolean(),
    keep_runs_for: fc.option(period, { nil: null }),
    keep_files_for: fc.option(period, { nil: null }),
  }) as unknown as fc.Arbitrary<typeof PING>
  const UNDECLARED = { ...PING, title: '', description: '', declared: false, may_start: false, may_configure: false }
  const UNKEPT = { ...UNDECLARED, keep_runs_for: null, keep_files_for: null } as unknown as typeof PING

  test.prop([fc.option(fc.array(task, { maxLength: 2 }), { nil: undefined }), fc.boolean()], {
    examples: [
      [[PING, UNKEPT], true],
      [undefined, true],
      [[], true],
      [[PING], false],
    ],
  })('are listed by title, or by name without one, each leading to its runs', async (listed, sees) => {
    const asked = await open(TasksPage, {}, sees ? [SEE] : [], { tasks: listed })
    expect(asked !== null).toBe(sees)
    if (!sees) return
    expect(screen.queryAllByRole('row').slice(1)).toHaveLength(listed?.length ?? 0)
    expect(inPage().queryAllByText('See its runs')).toHaveLength(listed?.length ?? 0)
    expect(has('There are no tasks.')).toBe(!listed?.length)
  })

  test.prop([task, fc.boolean()], {
    examples: [
      [PING, true],
      [PING, false],
      [UNKEPT, true],
      [{ ...UNDECLARED, files: true }, true],
      [{ ...PING, files: false }, true],
    ],
  })('open with what may be done to them', async (one, sees) => {
    // Only a described task can be started or changed.
    const shown = one.declared && one.keep_runs_for && one.keep_files_for ? one : { ...one, may_configure: false }
    const asked = await open(TaskPage, at({ name: 'a%2Fb' }), sees ? [SEE] : [], { task: shown })
    expect(asked !== null).toBe(sees)
    if (!sees) return
    expect(asked).toContain('/v0/tasks/a%2Fb/')
    expect(button('Start')).toBe(shown.may_start)
    expect(button('Save')).toBe(shown.may_configure)
    expect(has(/^The code doesn't describe this task/)).toBe(!shown.declared)
  })

  test.prop([fc.constant(null)])('are not found where there is none by that name', async () => {
    expect(await open(TaskPage, at({ name: 'ping' }), [SEE], {})).toBeNull()
  })

  test.prop([fc.boolean(), fc.boolean()])('are seen by superusers and holders alone', (superuser, holds) => {
    const me = { is_superuser: superuser, permissions: holds ? [SEE] : [] }
    expect(maySeeTaskRuns(me as never)).toBe(superuser || holds)
  })
})

const ACTS = [
  [RunAgainButton, 'Run again', 'run-again'],
  [StopRunButton, 'Stop', 'cancel'],
] as const

/** Every request sent, each answered with the same status. */
function answering(status: number) {
  freshDom()
  navigation.push.mockClear()
  navigation.refresh.mockClear()
  toast.error.mockClear()
  const sent: Request[] = []
  vi.stubGlobal('fetch', async (request: Request) => {
    sent.push(request)
    return json(status, status < 400 ? { id: 'r9' } : { detail: 'No.', code: 'no' })
  })
  return sent
}

describe('what staff do to a run or a task', () => {
  test.prop([fc.constantFrom(...ACTS), fc.boolean()], {
    examples: [
      [ACTS[0], true],
      [ACTS[0], false],
      [ACTS[1], true],
      [ACTS[1], false],
    ],
  })('is sent once under a key, and shows only what came of it', async ([Act, label, path], works) => {
    const sent = answering(works ? 201 : 400)
    render(<Act id="r1" />)
    fireEvent.click(screen.getByRole('button', { name: label }))
    const moved = () => navigation.push.mock.calls.length + navigation.refresh.mock.calls.length
    await waitFor(() => expect(moved() + toast.error.mock.calls.length).toBe(1))
    expect(sent.map((request) => new URL(request.url).pathname)).toEqual([`/v0/task-runs/r1/${path}/`])
    expect(sent[0].headers.get('Idempotency-Key')).toBeTruthy()
    expect(moved()).toBe(works ? 1 : 0)
  })

  test.prop([fc.jsonValue(), fc.string()])('types a value as JSON, or as the text it is', (value, text) => {
    expect(valueOf(JSON.stringify(value))).toEqual(JSON.parse(JSON.stringify(value)))
    expect(valueOf(`not ${text}`)).toBe(`not ${text}`)
  })

  const argument = fc.record({ required: fc.boolean(), secret: fc.boolean(), typed: fc.constantFrom('', '7', 'seven') })
  test.prop([fc.array(argument, { maxLength: 3 }), fc.boolean()], {
    examples: [
      [[], true],
      [
        [
          { required: true, secret: false, typed: '7' },
          { required: false, secret: true, typed: '' },
        ],
        true,
      ],
      [[{ required: true, secret: false, typed: '' }], true],
      [[{ required: false, secret: false, typed: 'seven' }], false],
      [[{ required: true, secret: true, typed: '' }], true],
    ],
  })('starts a task with what was typed, once it has what it needs', async (given, works) => {
    const sent = answering(works ? 201 : 400)
    const takes = given.map(({ required, secret }, index) => ({ name: `a${index}`, required, secret }))
    const one = { ...PING, takes }
    render(<StartTaskForm task={one as never} />)
    if (given.some(({ required, secret }) => required && secret)) {
      expect(button('Start')).toBe(false)
      return
    }
    const asked = given.map((each, index) => ({ ...each, name: `a${index}` })).filter(({ secret }) => !secret)
    for (const { name, typed } of asked) {
      fireEvent.change(screen.getByLabelText(name), { target: { value: 'x' } })
      fireEvent.change(screen.getByLabelText(name), { target: { value: typed } })
    }
    const start = screen.getByRole('button', { name: 'Start' }) as HTMLButtonElement
    expect(start.disabled).toBe(asked.some(({ required, typed }) => required && !typed))
    if (start.disabled) return
    fireEvent.click(start)
    await waitFor(() => expect(navigation.push.mock.calls.length + toast.error.mock.calls.length).toBe(1))
    const values: Record<string, unknown> = { '7': 7, seven: 'seven' }
    const kwargs = Object.fromEntries(
      asked.filter(({ typed }) => typed).map(({ name, typed }) => [name, values[typed]])
    )
    expect(await sent[0].json()).toEqual({ task: 'ping', kwargs })
    expect(navigation.push.mock.calls.length).toBe(works ? 1 : 0)
  })

  test.prop([period, period, fc.boolean(), fc.integer({ min: 0, max: 30 }), fc.boolean()], {
    examples: [
      [PING.keep_runs_for as never, SOON as never, true, 9, true],
      [PING.keep_runs_for as never, SOON as never, true, 0, true],
      [{ ...SOON, forever_allowed: true } as never, SOON as never, false, 9, false],
    ],
  })('changes how long runs are kept, sending that alone', async (runs, files, hasFiles, days, works) => {
    const sent = answering(works ? 200 : 400)
    const one = { ...PING, files: hasFiles, keep_runs_for: runs, keep_files_for: files }
    render(<TaskSettingsForm task={one as never} />)
    const kept = within(screen.getByRole('group', { name: 'Keep runs' }))
    expect(screen.queryByRole('group', { name: 'Keep files' }) !== null).toBe(hasFiles)
    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement
    expect(save.disabled).toBe(true)

    const forever = kept.queryByRole('radio', { name: 'For good' })
    expect(forever !== null).toBe(runs.forever_allowed)
    if (forever) fireEvent.click(forever)
    fireEvent.click(kept.getAllByRole('radio')[0])
    fireEvent.change(kept.getByRole('spinbutton'), { target: { value: String(days) } })
    expect(save.disabled).toBe(days === 0 || days * DAY === runs.effective)
    if (save.disabled) return
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'when_useful' } })
    fireEvent.click(save)
    await waitFor(() => expect(navigation.refresh.mock.calls.length + toast.error.mock.calls.length).toBe(1))
    expect(await sent[0].json()).toEqual({ log: 'when_useful', keep_runs_for: days * DAY })
    expect(navigation.refresh.mock.calls.length).toBe(works ? 1 : 0)
  })

  test.prop([fc.integer({ min: 1, max: 30 })])('changes how long files are kept', async (days) => {
    const sent = answering(200)
    const one = { ...PING, keep_files_for: { ...SOON, effective: 31 * DAY } }
    render(<TaskSettingsForm task={one as never} />)
    const box = within(screen.getByRole('group', { name: 'Keep files' })).getByRole('spinbutton')
    fireEvent.change(box, { target: { value: String(days) } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(navigation.refresh).toHaveBeenCalled())
    expect(await sent[0].json()).toEqual({ keep_files_for: days * DAY })
  })
})
