import ProfileHistory from '@/app/(authenticated)/profile/history'
import { deviceTimeZone } from '@/lib/age'
import { look } from '@/theme'

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const mockMe = jest.fn()
const mockHistory = jest.fn()
const mockCounts = jest.fn()
const mockDays = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    me: () => mockMe(),
    userHistory: (...args: unknown[]) => mockHistory(...args),
    userHistoryCounts: (...args: unknown[]) => mockCounts(...args),
    userHistoryDays: (...args: unknown[]) => mockDays(...args),
  }),
}))

const event = (id: number, more: Record<string, unknown> = {}) => ({
  event_id: id,
  part: 'user',
  about: null,
  event_created_at: '2027-01-02T12:30:00Z',
  action: 'update',
  changes: null,
  support_by: null,
  ...more,
})

const page = (results: unknown[], totalPages = 1) => ({
  data: { results, total_pages: totalPages, count: results.length },
})

async function opened() {
  const view = await render(<ProfileHistory />)
  await waitFor(() => expect(mockHistory).toHaveBeenCalled())
  return view
}

describe('ProfileHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockMe.mockResolvedValue({ data: { id: 'u1' } })
    mockCounts.mockResolvedValue({ data: undefined })
    mockDays.mockResolvedValue({ data: { days: [] } })
  })

  it("reads the signed-in account's own history, from the first page", async () => {
    mockHistory.mockResolvedValue(page([]))
    await opened()

    expect(mockHistory).toHaveBeenCalledWith('u1', { page: 1, part: [] })
    expect(screen.getByTestId('profile-history-heading').props.children).toBe('Activity log')
  })

  it('says there is nothing yet once it knows, and not before', async () => {
    mockHistory.mockReturnValue(new Promise(() => {}))
    const view = await opened()
    expect(screen.queryByTestId('profile-history-empty')).toBeNull()
    expect(screen.queryByTestId('profile-history-more')).toBeNull()
    await view.unmount()

    mockHistory.mockResolvedValue(page([]))
    await opened()
    await waitFor(() => expect(screen.getByTestId('profile-history-empty').props.children).toBe('Nothing to show yet.'))
  })

  it("says what was done and when, in the phone's own time", async () => {
    mockHistory.mockResolvedValue(page([event(1, { action: 'insert' })]))
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-title-user-1').props.children).toBe('Account created'))
    expect(screen.getByTestId('history-time-user-1').props.children).toBe(
      new Intl.DateTimeFormat('en', { timeStyle: 'short' }).format(new Date('2027-01-02T12:30:00Z'))
    )
    expect(screen.queryByTestId('profile-history-empty')).toBeNull()
  })

  it('names the fields an update changed, labelled, leaving out bookkeeping', async () => {
    mockHistory.mockResolvedValue(
      page([event(2, { changes: { first_name: ['', 'Ada'], updated_at: ['a', 'b'], nickname: ['', 'x'] } })])
    )
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-about-user-2').props.children).toBe('First name, nickname'))
  })

  it('names no fields for an update that changed only bookkeeping, nor for anything but an update', async () => {
    mockHistory.mockResolvedValue(
      page([event(3, { changes: { updated_at: ['a', 'b'] } }), event(4, { action: 'insert', changes: { email: 1 } })])
    )
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-user-3')).toBeTruthy())
    expect(screen.queryByTestId('history-about-user-3')).toBeNull()
    expect(screen.queryByTestId('history-about-user-4')).toBeNull()
  })

  it('says of what hangs off the account which one it was, rows numbered alike apart', async () => {
    mockHistory.mockResolvedValue(
      page([
        event(5, { part: 'email', action: 'insert', about: 'second@example.test' }),
        event(5, { part: 'session', action: 'delete', about: 'curl/8' }),
      ])
    )
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-title-email-5').props.children).toBe('Email address added'))
    expect(screen.getByTestId('history-about-email-5').props.children).toBe('second@example.test')
    expect(screen.getByTestId('history-title-session-5').props.children).toBe('Session ended')
    expect(screen.getAllByTestId(/^history-day-/)).toHaveLength(1)
    expect(screen.getByTestId('history-about-session-5').props.children).toBe('curl')
  })

  it('narrows to the types chosen, from the first page, and drops what was asked before', async () => {
    let late: (value: unknown) => void = () => undefined
    mockHistory
      .mockResolvedValueOnce(page([event(1)], 2))
      .mockReturnValueOnce(new Promise((settle) => (late = settle)))
      .mockResolvedValueOnce(page([]))
    await opened()
    await fireEvent.press(await screen.findByTestId('profile-history-more'))
    await fireEvent.press(screen.getByTestId('profile-history-filters-types'))
    await fireEvent.press(screen.getByTestId('profile-history-filters-email'))

    await waitFor(() => expect(screen.getByTestId('profile-history-empty').props.children).toBe('Nothing here.'))
    expect(mockHistory).toHaveBeenLastCalledWith('u1', { page: 1, part: ['email'] })
    await act(async () => late(page([event(2)], 2)))
    expect(screen.queryByTestId('history-user-2')).toBeNull()
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('says when support made the change', async () => {
    mockHistory.mockResolvedValue(page([event(6, { support_by: 'Grace' }), event(7)]))
    await opened()

    await waitFor(() =>
      expect(screen.getByTestId('history-support-user-6').props.children).toBe('By Grace, from support')
    )
    expect(screen.queryByTestId('history-support-user-7')).toBeNull()
  })
{%- endif %}

  it('shows older events below on request, until the last page', async () => {
    mockHistory.mockResolvedValueOnce(page([event(8)], 2)).mockResolvedValueOnce(page([event(9)], 2))
    await opened()

    expect(within(await screen.findByTestId('profile-history-more')).getByText('Show older')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-history-more'))

    await waitFor(() => expect(screen.getByTestId('history-user-9')).toBeTruthy())
    expect(mockHistory).toHaveBeenLastCalledWith('u1', { page: 2, part: [] })
    expect(screen.getByTestId('history-user-8')).toBeTruthy()
    expect(screen.queryByTestId('profile-history-more')).toBeNull()
  })

  it('shows nothing, and asks for no history, when the account cannot be read', async () => {
    mockMe.mockResolvedValue({ data: undefined })
    await render(<ProfileHistory />)

    await waitFor(() => expect(screen.getByTestId('profile-history-empty')).toBeTruthy())
    expect(mockHistory).not.toHaveBeenCalled()
    expect(screen.queryByTestId('profile-history-more')).toBeNull()
  })

  it('shows nothing it hears after the screen has gone', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockHistory.mockReturnValue(new Promise((settle) => (answer = settle)))
    const view = await opened()
    await view.unmount()
    answer(page([event(10)]))
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('history-user-10')).toBeNull()
  })

  it('offers the types there are any of, with how many, and goes back to all', async () => {
    mockCounts.mockResolvedValue({ data: { total: 3, counts: { email: 3 } } })
    mockHistory.mockResolvedValue(page([event(1)]))
    await opened()
    await fireEvent.press(screen.getByTestId('profile-history-filters-types'))
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1))
    expect(within(screen.getByTestId('profile-history-filters-email')).getByText('3')).toBeTruthy()
    expect(mockCounts.mock.calls).toEqual([['u1', {}]])
    expect(screen.queryByTestId('profile-history-narrowed')).toBeNull()

    await fireEvent.press(screen.getByTestId('profile-history-filters-email'))
    await waitFor(() => expect(screen.getByTestId('profile-history-narrowed-found').props.children).toBe('1 found'))
    expect(within(screen.getByTestId('profile-history-narrowed-all')).getByText('Show all')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-history-narrowed-all'))
    await waitFor(() => expect(mockHistory).toHaveBeenLastCalledWith('u1', { page: 1, part: [] }))
    expect(screen.queryByTestId('profile-history-narrowed')).toBeNull()
  })

  it('narrows to a day as well as to types, and goes on offering those there is nothing of', async () => {
    jest.useFakeTimers({
      now: new Date('2026-10-31T12:00:00Z'),
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate'],
    })
    mockCounts.mockImplementation(async (_, query) => ({ data: { counts: query.happened_from ? {} : { email: 1 } } }))
    mockDays.mockResolvedValue({ data: { days: ['2026-10-30'] } })
    mockHistory.mockResolvedValue(page([event(1)]))
    await opened()
    const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
    await press('profile-history-filters-types')
    await press('profile-history-filters-email')
    await press('profile-history-filters-first')
    await waitFor(() => expect(mockDays).toHaveBeenCalledWith('u1', '2026-10', deviceTimeZone()))
    expect(await screen.findByTestId('profile-history-filters-calendar-2026-10-30-has')).toBeTruthy()
    await press('profile-history-filters-calendar-2026-10-30')
    const days = { happened_from: '2026-10-30', happened_until: '2026-10-30' }
    await waitFor(() => expect(mockHistory).toHaveBeenLastCalledWith('u1', { page: 1, part: ['email'], ...days }))
    await waitFor(() => expect(mockCounts).toHaveBeenLastCalledWith('u1', days))
    await press('profile-history-filters-types')
    await waitFor(() => expect(screen.getAllByRole('checkbox')).toHaveLength(1))
    jest.useRealTimers()
  })

  it('marks no days, and has no numbers, when the account cannot be read', async () => {
    mockMe.mockResolvedValue({ data: undefined })
    await render(<ProfileHistory />)
    await fireEvent.press(screen.getByTestId('profile-history-filters-first'))
    expect(screen.queryAllByTestId(/-has$/)).toEqual([])
    expect([mockDays.mock.calls, mockCounts.mock.calls]).toEqual([[], []])
  })

  it('drops the numbers of days chosen before', async () => {
    let late: (value: unknown) => void = () => undefined
    mockCounts
      .mockReturnValueOnce(new Promise((settle) => (late = settle)))
      .mockResolvedValue({ data: { counts: { email: 1 } } })
    mockHistory.mockResolvedValue(page([]))
    await opened()
    await fireEvent.press(screen.getByTestId('profile-history-filters-first'))
    await fireEvent.press(screen.getByTestId('profile-history-filters-calendar-previous'))
    await fireEvent.press(screen.getAllByTestId(/^profile-history-filters-calendar-\d{4}-\d\d-01$/)[0])
    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2))
    await act(async () => late({ data: { counts: { session: 9 } } }))
    await fireEvent.press(screen.getByTestId('profile-history-filters-types'))
    expect(screen.getAllByRole('checkbox').map(({ props }) => props.testID)).toEqual(['profile-history-filters-email'])
  })

  it('is narrowed by a first day alone', async () => {
    mockHistory.mockResolvedValue(page([]))
    await opened()
    await fireEvent.press(screen.getByTestId('profile-history-filters-range'))
    await fireEvent.press(screen.getByTestId('profile-history-filters-calendar-previous'))
    await fireEvent.press(screen.getAllByTestId(/^profile-history-filters-calendar-\d{4}-\d\d-01$/)[0])
    expect(await screen.findByTestId('profile-history-narrowed')).toBeTruthy()
  })

  it('starts at the top', async () => {
    mockHistory.mockResolvedValue(page([]))
    await opened()
    expect(screen.getByTestId('profile-history').props.contentContainerStyle).toEqual(look.screen(true))
  })
})
