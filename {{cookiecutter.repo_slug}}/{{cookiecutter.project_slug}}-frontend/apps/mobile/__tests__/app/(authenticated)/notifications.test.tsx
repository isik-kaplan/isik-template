import Notifications from '@/app/(authenticated)/notifications'
import { deviceTimeZone } from '@/lib/age'

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const mockList = jest.fn()
const mockRead = jest.fn()
const mockReadAll = jest.fn()
const mockCounts = jest.fn()
const mockDays = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    notifications: async (query: unknown) => ({ response: { status: 200 }, ...(await mockList(query)) }),
    notificationCounts: (query: unknown) => mockCounts(query),
    notificationDays: (...asked: unknown[]) => mockDays(...asked),
    markNotificationRead: async (id: string) => ({ response: { status: 200 }, ...(await mockRead(id)) }),
    markAllNotificationsRead: async () => ({ response: { status: 200 }, ...(await mockReadAll()) }),
  }),
}))
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return { router: { back: jest.fn() }, Link: Text }
})

const item = (id: string, read_at: string | null, message: string | null = `Message ${id}`) => ({
  id,
  kind: 'token_created',
  variant: null,
  topic: 'security',
  title: null as string | null,
  message,
  read_at,
  created_at: '2026-10-30T12:00:00Z',
})
const READ = '2026-10-30T13:00:00Z'
const pageOf = (total_pages: number, ...results: object[]) => ({
  data: { total_pages, count: results.length, results },
})
const said = (testID: string) => screen.queryByTestId(testID)?.props.children
const has = (testID: string) => screen.queryByTestId(testID) !== null
const press = async (testID: string) => fireEvent.press(await screen.findByTestId(testID))
const listed = () => screen.queryAllByTestId(/^notification-title-/).map((row) => row.props.testID.slice(19))
const isUnread = (id: string) => screen.getByTestId(`notification-title-${id}`).props.style.fontWeight === '600'
const narrowTo = async (topic: string) => {
  await press('notifications-filters-types')
  await press(`notifications-filters-${topic}`)
}

describe('Notifications', () => {
  beforeEach(() => {
    for (const mock of [mockList, mockRead, mockReadAll, mockCounts, mockDays]) mock.mockReset()
    mockCounts.mockResolvedValue({ data: undefined })
    mockDays.mockResolvedValue({ data: { days: ['2026-10-30'] } })
  })

  it('has the unread on top, and those read under their day', async () => {
    mockList.mockResolvedValue(pageOf(1, item('n3', READ), item('n2', null), item('n1', READ)))
    await render(<Notifications />)
    await waitFor(() => expect(listed()).toEqual(['n2', 'n3', 'n1']))
    expect(said('notifications-heading')).toBe('Notifications')
    expect(said('notification-title-n2')).toBe('Message n2')
    expect([said('notification-label-new'), said('notification-count-new')]).toEqual(['New', 1])
    expect(['n3', 'n2', 'n1'].map(isUnread)).toEqual([false, true, false])
    expect(has('notifications-empty')).toBe(false)
    expect(has('notifications-narrowed')).toBe(false)
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: [] })
    expect(mockCounts.mock.calls).toEqual([[{}]])
  })

  it("names a notification's kind where it has no message, and heads one that has a title with it", async () => {
    mockList.mockResolvedValue(pageOf(1, item('n2', null, null), { ...item('n1', null), title: 'Down on Sunday' }))
    await render(<Notifications />)
    await waitFor(() => expect(said('notification-title-n2')).toBe('token_created'))
    expect(has('notification-message-n2')).toBe(false)
    expect([said('notification-title-n1'), said('notification-message-n1')]).toEqual(['Down on Sunday', 'Message n1'])
  })

  it('leads on from one that has such a place, which reads it', async () => {
    const reset = { ...item('n2', null), kind: 'second_factor_reset' }
    mockList.mockResolvedValue(pageOf(1, reset, { ...item('n1', null), kind: 'one_off' }))
    mockRead.mockResolvedValue({ data: { ...reset, read_at: READ } })
    await render(<Notifications />)
    await waitFor(() => expect(said('notification-step-n2')).toBe('See two-factor'))
    expect(screen.getByTestId('notification-step-n2').props.href).toBe('/profile/two-factor')
    expect(has('notification-step-n1')).toBe(false)
    await press('notification-step-n2')
    expect(mockRead).toHaveBeenCalledWith('n2')
  })

  it('offers the topics there are any of, with how many, and narrows to those chosen', async () => {
    mockCounts.mockResolvedValue({ data: { total: 4, unread: 0, counts: { security: 4, other: 0 } } })
    mockList.mockResolvedValue(pageOf(1))
    await render(<Notifications />)
    await waitFor(() => expect(said('notifications-empty')).toBe('Nothing yet.'))
    await press('notifications-filters-types')
    expect(
      within(screen.getByTestId('notifications-filters-options'))
        .getAllByRole('checkbox')
        .map(({ props }) => props.testID)
    ).toEqual(['notifications-filters-security', 'notifications-filters-other'])
    expect(within(screen.getByTestId('notifications-filters-security')).getByText('4')).toBeTruthy()

    await press('notifications-filters-security')
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: ['security'] }))
    await waitFor(() => expect(said('notifications-empty')).toBe('Nothing here.'))
    expect(said('notifications-narrowed-found')).toBe('0 found')
    expect(mockCounts).toHaveBeenCalledTimes(1)

    await press('notifications-narrowed-all')
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: [] }))
    expect(has('notifications-narrowed')).toBe(false)
  })

  it('narrows to a day, keeping the topics chosen, and goes on offering one of them there is nothing of', async () => {
    jest.useFakeTimers({
      now: new Date('2026-10-31T12:00:00Z'),
      doNotFake: ['setTimeout', 'setInterval', 'setImmediate'],
    })
    mockCounts.mockImplementation(async (query) => ({ data: { counts: query.happened_from ? {} : { security: 4 } } }))
    mockList.mockResolvedValue(pageOf(1, item('n1', null)))
    await render(<Notifications />)
    await narrowTo('security')
    await press('notifications-filters-first')
    expect(mockDays).toHaveBeenCalledWith('2026-10', deviceTimeZone())
    await waitFor(() => expect(has('notifications-filters-calendar-2026-10-30-has')).toBe(true))
    await press('notifications-filters-calendar-2026-10-30')
    const days = { happened_from: '2026-10-30', happened_until: '2026-10-30' }
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: ['security'], ...days }))
    expect(mockCounts).toHaveBeenLastCalledWith(days)
    await waitFor(() => expect(said('notifications-narrowed-found')).toBe('1 found'))
    expect(has('notification-label-new')).toBe(false)
    await press('notifications-filters-types')
    expect(has('notifications-filters-security')).toBe(true)
    expect(has('notifications-filters-other')).toBe(false)
    jest.useRealTimers()
  })

  it('is narrowed by a first day alone', async () => {
    mockList.mockResolvedValue(pageOf(1))
    await render(<Notifications />)
    await press('notifications-filters-range')
    await press('notifications-filters-calendar-previous')
    await fireEvent.press(screen.getAllByTestId(/^notifications-filters-calendar-\d{4}-\d\d-01$/)[0])
    await waitFor(() => expect(has('notifications-narrowed')).toBe(true))
  })

  it('marks no days where they cannot be read', async () => {
    mockDays.mockResolvedValue({ data: undefined })
    mockList.mockResolvedValue(pageOf(1))
    await render(<Notifications />)
    await press('notifications-filters-first')
    expect(screen.queryAllByTestId(/-has$/)).toEqual([])
  })

  it('drops an answer to what was asked before something else was chosen', async () => {
    let late: (value: unknown) => void = () => undefined
    mockList
      .mockReturnValueOnce(new Promise((settle) => (late = settle)))
      .mockResolvedValue(pageOf(1, item('n2', null)))
    await render(<Notifications />)
    await narrowTo('other')
    await waitFor(() => expect(listed()).toEqual(['n2']))
    await act(async () => late(pageOf(1, item('n1', null))))
    expect(listed()).toEqual(['n2'])
  })

  it('drops the numbers of days chosen before', async () => {
    let late: (value: unknown) => void = () => undefined
    mockCounts
      .mockReturnValueOnce(new Promise((settle) => (late = settle)))
      .mockResolvedValue({ data: { counts: { other: 1 } } })
    mockList.mockResolvedValue(pageOf(1))
    await render(<Notifications />)
    await press('notifications-filters-first')
    await press('notifications-filters-calendar-previous')
    await fireEvent.press(screen.getAllByTestId(/^notifications-filters-calendar-\d{4}-\d\d-01$/)[0])
    await waitFor(() => expect(mockCounts).toHaveBeenCalledTimes(2))
    await act(async () => late({ data: { counts: { security: 9 } } }))
    await press('notifications-filters-types')
    expect([has('notifications-filters-other'), has('notifications-filters-security')]).toEqual([true, false])
  })

  it('says so when there is nothing yet, and offers nothing to mark', async () => {
    mockList.mockResolvedValue(pageOf(1))
    await render(<Notifications />)
    await waitFor(() => expect(said('notifications-empty')).toBe('Nothing yet.'))
    expect(has('notifications-read-all')).toBe(false)
  })

  it('shows nothing, not "nothing yet", while it loads', async () => {
    mockList.mockResolvedValue({ data: undefined })
    const failed = await render(<Notifications />)
    await waitFor(() => expect(has('notifications-empty')).toBe(true))
    await failed.unmount()
    mockList.mockReturnValue(new Promise(() => undefined))
    await render(<Notifications />)
    expect([has('notifications-empty'), has('notification'), has('notifications-older')]).toEqual([false, false, false])
  })

  it('marks one read when it is pressed, and only that one, which stays where it was', async () => {
    mockList.mockResolvedValue(pageOf(1, item('n2', null), item('n1', null)))
    mockRead.mockResolvedValue({ data: item('n2', READ) })
    await render(<Notifications />)
    await press('notification-press-n2')
    await waitFor(() => expect(isUnread('n2')).toBe(false))
    expect(isUnread('n1')).toBe(true)
    expect(said('notification-count-new')).toBe(2)
    await press('notification-press-n2')
    expect(mockRead.mock.calls).toEqual([['n2']])
  })

  it('keeps it unread when marking it failed', async () => {
    mockList.mockResolvedValue(pageOf(1, item('n1', null)))
    mockRead.mockResolvedValue({ data: undefined })
    await render(<Notifications />)
    await press('notification-press-n1')
    await waitFor(() => expect(mockRead).toHaveBeenCalled())
    expect(isUnread('n1')).toBe(true)
  })

  it('marks them all read, then shows them as the API has them', async () => {
    mockList
      .mockResolvedValueOnce(pageOf(1, item('n2', null), item('n1', null)))
      .mockResolvedValueOnce(pageOf(1, item('n2', READ), item('n1', READ)))
    mockReadAll.mockResolvedValue({ data: { marked: 2 } })
    await render(<Notifications />)
    await waitFor(() => expect(said('notifications-read-all-label')).toBe('Mark all as read'))
    await press('notifications-read-all')
    await waitFor(() => expect(has('notifications-read-all')).toBe(false))
    expect(mockReadAll).toHaveBeenCalled()
    expect(['n2', 'n1'].map(isUnread)).toEqual([false, false])
  })

  it('lists what it is narrowed to again once all are read', async () => {
    mockList.mockResolvedValue(pageOf(1, item('n1', null)))
    mockReadAll.mockResolvedValue({ data: { marked: 1 } })
    await render(<Notifications />)
    await narrowTo('security')
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2))
    await press('notifications-read-all')
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(3))
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: ['security'] })
  })

  it('keeps what it showed when the list fails after marking them all', async () => {
    mockList.mockResolvedValueOnce(pageOf(1, item('n1', null))).mockResolvedValueOnce({ data: undefined })
    mockReadAll.mockResolvedValue({ data: { marked: 1 } })
    await render(<Notifications />)
    await press('notifications-read-all')
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2))
    expect(isUnread('n1')).toBe(true)
  })

  it('shows older ones a page at a time until there are none, and none of them twice', async () => {
    mockList
      .mockResolvedValueOnce(pageOf(3, item('n5', null), item('n4', null)))
      .mockResolvedValueOnce(pageOf(3, item('n4', null), item('n3', null)))
      .mockResolvedValueOnce(pageOf(3, item('n2', null)))
    await render(<Notifications />)
    expect(within(await screen.findByTestId('notifications-older')).getByText('Show older')).toBeTruthy()
    await press('notifications-older')
    await waitFor(() => expect(listed()).toEqual(['n5', 'n4', 'n3']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 2, topic: [] })
    await press('notifications-older')
    await waitFor(() => expect(listed()).toEqual(['n5', 'n4', 'n3', 'n2']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 3, topic: [] })
    expect(has('notifications-older')).toBe(false)
  })

  it('keeps what it showed when older ones cannot be read, and asks for the same page again', async () => {
    mockList
      .mockResolvedValueOnce(pageOf(2, item('n2', null)))
      .mockResolvedValueOnce({ data: undefined })
      .mockResolvedValueOnce(pageOf(2, item('n1', null)))
    await render(<Notifications />)
    await press('notifications-older')
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2))
    expect(listed()).toEqual(['n2'])
    await press('notifications-older')
    await waitFor(() => expect(listed()).toEqual(['n2', 'n1']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 2, topic: [] })
  })

  it('starts from the newest again once something else is chosen, or all are read', async () => {
    mockReadAll.mockResolvedValue({ data: { marked: 1 } })
    mockList.mockImplementation(async ({ page }) => pageOf(2, item(`n${page}`, null)))
    await render(<Notifications />)
    await press('notifications-older')
    await waitFor(() => expect(listed()).toEqual(['n1', 'n2']))
    await press('notifications-read-all')
    await waitFor(() => expect(listed()).toEqual(['n1']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: [] })

    await press('notifications-older')
    await waitFor(() => expect(listed()).toEqual(['n1', 'n2']))
    await narrowTo('security')
    await waitFor(() => expect(listed()).toEqual(['n1']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, topic: ['security'] })
  })

  it('shows nothing of what was chosen when it cannot be read, and not how much there is', async () => {
    mockList.mockResolvedValueOnce(pageOf(2, item('n1', null))).mockResolvedValueOnce({ data: undefined })
    await render(<Notifications />)
    await narrowTo('security')
    await waitFor(() => expect(listed()).toEqual([]))
    expect(has('notifications-older')).toBe(false)
    expect(said('notifications-narrowed-found')).toBe('')
  })

  it('does not update state after unmount', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    let resolve: (value: unknown) => void = () => undefined
    mockList.mockReturnValue(new Promise((r) => (resolve = r)))
    const { unmount } = await render(<Notifications />)
    await unmount()
    resolve(pageOf(1, item('n1', null)))
    await new Promise((r) => setTimeout(r, 0))
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
})
