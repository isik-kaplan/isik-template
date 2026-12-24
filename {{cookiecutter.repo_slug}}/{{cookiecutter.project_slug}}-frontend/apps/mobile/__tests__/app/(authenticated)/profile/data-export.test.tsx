import DataExport from '@/app/(authenticated)/profile/data-export'
import { LOOK_AGAIN_MS, useDataExportOffered } from '@/lib/useDataExport'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native'

const mockStanding = jest.fn()
const mockAsk = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({ dataExports: () => mockStanding(), requestDataExport: (key: string) => mockAsk(key) }),
}))
const mockSave = jest.fn()
jest.mock('@/lib/saveDataExport', () => ({ saveDataExport: (...args: unknown[]) => mockSave(...args) }))
jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))

type Export = ApiType<'DataExport'>
const NOTHING: ApiType<'OwnDataExports'> = { enabled: true, keep_days: 7, next_at: null, exports: [] }
const copy = (status: Export['status'], fields: Partial<Export> = {}): Export => ({
  id: 'e1',
  status,
  by_staff: false,
  created_at: '2026-12-01T10:00:00Z',
  ready_at: status === 'ready' ? '2026-12-01T10:05:00Z' : null,
  expires_at: status === 'ready' ? '2026-12-08T10:05:00Z' : null,
  ...fields,
})
const at = (iso: string) =>
  new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

function deferred<T>() {
  let resolve: (value: T) => void = () => {}
  const promise = new Promise<T>((settle) => (resolve = settle))
  return { promise, resolve }
}

async function showing(standing: Partial<typeof NOTHING> = {}) {
  mockStanding.mockResolvedValue({ data: { ...NOTHING, ...standing } })
  const view = await render(<DataExport />)
  await waitFor(() => expect(screen.getByTestId('data-export')).toBeTruthy())
  return view
}

const said = (testID: string) => screen.queryByTestId(testID)?.props.children
const shut = (testID: string) => screen.getByTestId(testID).props.accessibilityState.disabled

describe('DataExport', () => {
  beforeEach(() => jest.clearAllMocks())
  afterEach(() => jest.useRealTimers())

  it('waits to be told how it stands, and stays so when it is not', async () => {
    mockStanding.mockResolvedValue({ data: undefined })
    await render(<DataExport />)
    await waitFor(() => expect(mockStanding).toHaveBeenCalled())

    expect(screen.getByTestId('data-export-loading')).toBeTruthy()
  })

  it('waits too while the phone cannot say who is asking', async () => {
    mockStanding.mockRejectedValue(new Error('locked'))
    await render(<DataExport />)
    await waitFor(() => expect(mockStanding).toHaveBeenCalled())

    expect(screen.getByTestId('data-export-loading')).toBeTruthy()
  })

  it('shows nothing it hears after the screen has gone', async () => {
    const answer = deferred<unknown>()
    mockStanding.mockReturnValue(answer.promise)
    const view = await render(<DataExport />)
    await view.unmount()

    answer.resolve({ data: NOTHING })
    await answer.promise

    expect(screen.queryByTestId('data-export')).toBeNull()
  })

  it('says what a copy is and for how long it can be downloaded', async () => {
    const view = await showing()

    expect(said('data-export-heading')).toBe('Your data')
    expect(said('data-export-explained')).toBe(
      "Get a copy of what your account holds, with the files you uploaded. Preparing it can take a while, so we tell you when it's ready. It can be downloaded for 7 days."
    )
    expect(said('data-export-ask-label')).toBe('Ask for a copy')
    expect(shut('data-export-ask')).toBe(false)
    for (const absent of ['data-export-next', 'data-export-error', 'data-export-saved'])
      expect(screen.queryByTestId(absent)).toBeNull()
    await view.unmount()

    await showing({ keep_days: 1 })
    expect(said('data-export-explained')).toMatch(/It can be downloaded for a day\.$/)
  })

  it('says so while no copies are made here', async () => {
    await showing({ enabled: false })

    expect(said('data-export-explained')).toBe("Copies aren't made here. Ask the people who run this site for yours.")
    expect(screen.queryByTestId('data-export-ask')).toBeNull()
  })

  it('asks once, held shut meanwhile, then looks again', async () => {
    const asked = deferred<unknown>()
    mockAsk.mockReturnValue(asked.promise)
    await showing()

    fireEvent.press(screen.getByTestId('data-export-ask'))
    await waitFor(() => expect(shut('data-export-ask')).toBe(true))
    expect(mockAsk.mock.calls).toEqual([[expect.stringMatching(/^[0-9a-f-]{36}$/)]])
    mockStanding.mockResolvedValue({ data: { ...NOTHING, exports: [copy('queued')] } })
    asked.resolve({ response: { ok: true, status: 202 } })

    await waitFor(() => expect(said('data-export-standing-e1')).toBe('Being prepared. You can leave this screen.'))
    expect(screen.queryByTestId('data-export-error')).toBeNull()
  })

  it('looks again where it may not be asked for now', async () => {
    mockAsk.mockResolvedValue({ response: { ok: false, status: 409 } })
    await showing()
    mockStanding.mockResolvedValue({ data: { ...NOTHING, next_at: '2026-12-02T10:00:00Z' } })

    await fireEvent.press(screen.getByTestId('data-export-ask'))

    await waitFor(() =>
      expect(said('data-export-next')).toBe(`You can ask for the next one from ${at('2026-12-02T10:00:00Z')}.`)
    )
    expect(shut('data-export-ask')).toBe(true)
    expect(screen.queryByTestId('data-export-error')).toBeNull()
  })

  it.each([
    ['refused', async () => ({ response: { ok: false, status: 500 } })],
    ['never sent', async () => Promise.reject(new Error('locked'))],
  ])('says so when it could not be asked for, until it is tried again: %s', async (_how, answer) => {
    mockAsk.mockImplementationOnce(answer)
    await showing()

    await fireEvent.press(screen.getByTestId('data-export-ask'))
    await waitFor(() => expect(said('data-export-error')).toBe('Your copy could not be asked for. Try again.'))
    expect(shut('data-export-ask')).toBe(false)
    expect(mockStanding).toHaveBeenCalledTimes(1)

    mockAsk.mockReturnValue(new Promise(() => {}))
    fireEvent.press(screen.getByTestId('data-export-ask'))
    await waitFor(() => expect(screen.queryByTestId('data-export-error')).toBeNull())
  })

  it.each(['queued', 'building'] as const)(
    'looks again every few seconds while one is %s',
    async (status) => {
      await showing({ next_at: '2026-12-02T10:00:00Z', exports: [copy(status)] })
      expect(said('data-export-asked-e1')).toBe(`Asked for ${at('2026-12-01T10:00:00Z')}`)
      expect(screen.queryByTestId('data-export-save-e1')).toBeNull()
      expect(screen.queryByTestId('data-export-next')).toBeNull()
      expect(shut('data-export-ask')).toBe(true)

      const looked = mockStanding.mock.calls.length
      mockStanding.mockResolvedValue({ data: { ...NOTHING, exports: [copy('ready')] } })
      await waitFor(() => expect(screen.getByTestId('data-export-save-e1')).toBeTruthy(), {
        timeout: LOOK_AGAIN_MS * 2,
      })
      expect(mockStanding).toHaveBeenCalledTimes(looked + 1)
    },
    15_000
  )

  it('does not look again while none is being prepared', async () => {
    jest.useFakeTimers()
    await showing({ exports: [copy('ready')] })

    await act(() => jest.advanceTimersByTimeAsync(LOOK_AGAIN_MS * 3))

    expect(mockStanding).toHaveBeenCalledTimes(1)
  })

  it('saves a ready one, saying until when it can be, and that it was', async () => {
    const saved = deferred<boolean>()
    mockSave.mockReturnValue(saved.promise)
    await showing({ exports: [copy('ready', { by_staff: true })] })
    expect(said('data-export-asked-e1')).toBe(`Prepared for you by staff ${at('2026-12-01T10:00:00Z')}`)
    expect(said('data-export-standing-e1')).toBe(`Ready to download until ${at('2026-12-08T10:05:00Z')}.`)
    expect(screen.getByText('Download')).toBeTruthy()
    // What it says wraps beside the button rather than pushing it off the screen.
    expect(screen.getByTestId('data-export-asked-e1').parent?.props.style).toEqual({ flex: 1 })

    fireEvent.press(screen.getByTestId('data-export-save-e1'))
    await waitFor(() => expect(shut('data-export-save-e1')).toBe(true))
    expect(mockSave.mock.calls).toEqual([['e1', '2026-12-01T10:05:00Z']])
    saved.resolve(true)

    await waitFor(() => expect(said('data-export-saved')).toBe('Saved to your phone.'))
    expect(shut('data-export-save-e1')).toBe(false)
  })

  it('says nothing more where the phone said it, or nothing was saved', async () => {
    mockSave.mockResolvedValue(false)
    await showing({ exports: [copy('ready')] })

    await fireEvent.press(screen.getByTestId('data-export-save-e1'))

    await waitFor(() => expect(shut('data-export-save-e1')).toBe(false))
    expect(screen.queryByTestId('data-export-saved')).toBeNull()
    expect(screen.queryByTestId('data-export-error')).toBeNull()
  })

  it('says so when it could not be downloaded', async () => {
    mockSave.mockRejectedValue(new Error('404'))
    await showing({ exports: [copy('ready')] })

    await fireEvent.press(screen.getByTestId('data-export-save-e1'))

    await waitFor(() => expect(said('data-export-error')).toBe('It could not be downloaded. Try again.'))
  })

  it('says a failed one has to be asked for again', async () => {
    await showing({ exports: [copy('failed')] })

    expect(said('data-export-standing-e1')).toBe("This one couldn't be made. Ask for it again.")
    expect(screen.queryByTestId('data-export-save-e1')).toBeNull()
    expect(shut('data-export-ask')).toBe(false)
  })

  it('says nothing of a download that ends after the screen has gone', async () => {
    const saved = deferred<boolean>()
    mockSave.mockReturnValue(saved.promise)
    const view = await showing({ exports: [copy('ready')] })
    await fireEvent.press(screen.getByTestId('data-export-save-e1'))
    await view.unmount()

    saved.resolve(true)
    await act(async () => {
      await saved.promise
    })

    expect(screen.queryByTestId('data-export-saved')).toBeNull()
  })
})

describe('useDataExportOffered', () => {
  beforeEach(() => jest.clearAllMocks())

  it.each([
    ['nothing said yet', undefined, false],
    ['copies made here', NOTHING, true],
    ['none made here', { ...NOTHING, enabled: false }, false],
    ['one staff prepared', { ...NOTHING, enabled: false, exports: [copy('ready', { by_staff: true })] }, true],
  ])('with %s', async (_what, data, offered) => {
    mockStanding.mockResolvedValue({ data })
    const { result } = await renderHook(() => useDataExportOffered())
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)))

    expect(result.current).toBe(offered)
  })
})
