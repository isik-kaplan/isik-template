import Notifications from '@/app/(authenticated)/notifications'
import { look, themeOf } from '@/theme'

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const mockList = jest.fn()
const mockRead = jest.fn()
const mockReadAll = jest.fn()
const mockKinds = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    notifications: async (query: unknown) => ({ response: { status: 200 }, ...(await mockList(query)) }),
    notificationKinds: () => mockKinds(),
    markNotificationRead: async (id: string) => ({ response: { status: 200 }, ...(await mockRead(id)) }),
    markAllNotificationsRead: async () => ({ response: { status: 200 }, ...(await mockReadAll()) }),
  }),
}))

const item = (id: string, read_at: string | null, message: string | null = `Message ${id}`) => ({
  id,
  kind: 'token_created',
  title: null as string | null,
  message,
  read_at,
})

describe('Notifications', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockKinds.mockResolvedValue({ data: undefined })
  })

  it('lists each notification, newest first as the API gives them, marking the unread', async () => {
    mockList.mockResolvedValue({ data: { results: [item('n2', null), item('n1', '2026-10-30T00:00:00Z')] } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-message-n2').props.children).toBe('Message n2'))
    expect(screen.getByTestId('notification-message-n1').props.children).toBe('Message n1')
    expect(screen.getByTestId('notification-unread-n2').props.children).toBe('New')
    expect(screen.queryByTestId('notification-unread-n1')).toBeNull()
    expect(screen.getByTestId('notification-n2')).toBeTruthy()
    expect(screen.queryByTestId('notifications-empty')).toBeNull()
    expect(screen.getByTestId('notifications-heading').props.children).toBe('Notifications')
  })

  it("names a notification's kind where it has no message", async () => {
    mockList.mockResolvedValue({ data: { results: [item('n1', null, null)] } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-message-n1').props.children).toBe('token_created'))
  })

  it('heads one that has a title with it', async () => {
    mockList.mockResolvedValue({ data: { results: [{ ...item('n1', null), title: 'Down on Sunday' }] } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-title-n1').props.children).toBe('Down on Sunday'))
    expect(screen.getByTestId('notification-message-n1').props.style).toEqual(look.muted(themeOf('light')))
  })

  it('narrows to the types chosen, of those that reach an inbox, until none is', async () => {
    const kind = (name: string, label: string | null, channels: object) => ({ kind: name, label, channels })
    mockKinds.mockResolvedValue({
      data: [
        kind('token_created', 'New tokens', { inbox: { policy: 'mandatory' } }),
        kind('yours', null, { inbox: { policy: 'default_on' } }),
        kind('mailed', 'Mailed', { inbox: { policy: 'never' } }),
        kind('posted', 'Posted', { email: { policy: 'mandatory' } }),
      ],
    })
    mockList.mockResolvedValue({ data: { results: [] } })
    await render(<Notifications />)
    await fireEvent.press(await screen.findByTestId('notifications-types-open'))
    expect(screen.getAllByTestId(/^notifications-types-/).map((each) => each.props.testID)).toEqual([
      'notifications-types-open',
      'notifications-types-token_created',
      'notifications-types-yours',
    ])
    expect(within(screen.getByTestId('notifications-types-yours')).getByText('yours')).toBeTruthy()
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, kind: [] })

    await fireEvent.press(screen.getByTestId('notifications-types-yours'))
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith({ page: 1, kind: ['yours'] }))
    expect(screen.getByTestId('notifications-empty').props.children).toBe('Nothing of these types.')

    await fireEvent.press(screen.getByTestId('notifications-types-yours'))
    await waitFor(() => expect(mockList).toHaveBeenLastCalledWith({ page: 1, kind: [] }))
    expect(screen.getByTestId('notifications-empty').props.children).toBe('Nothing yet.')
  })

  it('offers no types while they cannot be read', async () => {
    mockList.mockResolvedValue({ data: { results: [] } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notifications-empty')).toBeTruthy())
    expect(screen.queryByTestId('notifications-types')).toBeNull()
  })

  it('drops an answer to what was asked before other types were chosen', async () => {
    mockKinds.mockResolvedValue({ data: [{ kind: 'a', label: 'A', channels: { inbox: { policy: 'mandatory' } } }] })
    let late: (value: unknown) => void = () => undefined
    mockList
      .mockReturnValueOnce(new Promise((settle) => (late = settle)))
      .mockResolvedValueOnce({ data: { results: [item('n2', null)] } })
    await render(<Notifications />)
    await fireEvent.press(await screen.findByTestId('notifications-types-open'))
    await fireEvent.press(screen.getByTestId('notifications-types-a'))
    await waitFor(() => expect(screen.getByTestId('notification-n2')).toBeTruthy())
    await act(async () => late({ data: { results: [item('n1', null)] } }))
    expect(screen.queryByTestId('notification-n1')).toBeNull()
  })

  it('says so when there is nothing yet, and offers nothing to mark', async () => {
    mockList.mockResolvedValue({ data: { results: [] } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notifications-empty').props.children).toBe('Nothing yet.'))
    expect(screen.queryByTestId('notifications-read-all')).toBeNull()
  })

  it('shows nothing, not "nothing yet", while it loads or when the list fails', async () => {
    mockList.mockResolvedValue({ data: undefined })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notifications-empty')).toBeTruthy())
    mockList.mockReturnValue(new Promise(() => undefined))
    await render(<Notifications />)
    expect(screen.queryByTestId('notifications-empty')).toBeNull()
    expect(screen.queryAllByTestId(/^notification-/)).toEqual([])
    expect(screen.queryByTestId('notifications-older')).toBeNull()
  })

  it('marks one read when it is pressed, and only that one', async () => {
    mockList.mockResolvedValue({ data: { results: [item('n2', null), item('n1', null)] } })
    mockRead.mockResolvedValue({ data: item('n2', '2026-10-30T00:00:00Z') })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-read-n2')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notification-read-n2'))
    await waitFor(() => expect(screen.queryByTestId('notification-unread-n2')).toBeNull())
    expect(mockRead).toHaveBeenCalledWith('n2')
    expect(screen.getByTestId('notification-unread-n1')).toBeTruthy()
  })

  it('keeps it unread when marking it failed', async () => {
    mockList.mockResolvedValue({ data: { results: [item('n1', null)] } })
    mockRead.mockResolvedValue({ data: undefined })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-read-n1')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notification-read-n1'))
    await waitFor(() => expect(mockRead).toHaveBeenCalled())
    expect(screen.getByTestId('notification-unread-n1')).toBeTruthy()
  })

  it('does not mark again one already read', async () => {
    mockList.mockResolvedValue({ data: { results: [item('n1', '2026-10-30T00:00:00Z')] } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notification-read-n1')).toBeTruthy())
    expect(screen.getByTestId('notification-read-n1').props.accessibilityState).toEqual({ disabled: true })
  })

  it('marks them all read, then shows them as the API has them', async () => {
    mockList
      .mockResolvedValueOnce({ data: { results: [item('n2', null), item('n1', null)] } })
      .mockResolvedValueOnce({ data: { results: [item('n2', 'x'), item('n1', 'x')] } })
    mockReadAll.mockResolvedValue({ data: { marked: 2 } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notifications-read-all')).toBeTruthy())
    expect(screen.getByTestId('notifications-read-all-label').props.children).toBe('Mark all as read')
    await fireEvent.press(screen.getByTestId('notifications-read-all'))
    await waitFor(() => expect(screen.queryByTestId('notifications-read-all')).toBeNull())
    expect(mockReadAll).toHaveBeenCalled()
    expect(screen.queryByTestId('notification-unread-n1')).toBeNull()
  })

  it('lists the types chosen again once all are read', async () => {
    mockKinds.mockResolvedValue({ data: [{ kind: 'a', label: 'A', channels: { inbox: { policy: 'mandatory' } } }] })
    mockList.mockResolvedValue({ data: { results: [item('n1', null)] } })
    mockReadAll.mockResolvedValue({ data: { marked: 1 } })
    await render(<Notifications />)
    await fireEvent.press(await screen.findByTestId('notifications-types-open'))
    await fireEvent.press(screen.getByTestId('notifications-types-a'))
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2))
    await fireEvent.press(await screen.findByTestId('notifications-read-all'))
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(3))
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, kind: ['a'] })
  })

  it('keeps what it showed when the list fails after marking them all', async () => {
    mockList.mockResolvedValueOnce({ data: { results: [item('n1', null)] } }).mockResolvedValueOnce({ data: undefined })
    mockReadAll.mockResolvedValue({ data: { marked: 1 } })
    await render(<Notifications />)
    await waitFor(() => expect(screen.getByTestId('notifications-read-all')).toBeTruthy())
    await fireEvent.press(screen.getByTestId('notifications-read-all'))
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2))
    expect(screen.getByTestId('notification-unread-n1')).toBeTruthy()
  })

  const pageOf = (total_pages: number, ...results: object[]) => ({ data: { total_pages, results } })
  const listed = () => screen.queryAllByTestId(/^notification-message-/).map((row) => row.props.testID.slice(21))
  const older = () => screen.queryByTestId('notifications-older')

  it('shows older ones a page at a time until there are none, and none of them twice', async () => {
    mockList
      .mockResolvedValueOnce(pageOf(3, item('n5', null), item('n4', null)))
      .mockResolvedValueOnce(pageOf(3, item('n4', null), item('n3', null)))
      .mockResolvedValueOnce(pageOf(3, item('n2', null)))
    await render(<Notifications />)
    expect(within(await screen.findByTestId('notifications-older')).getByText('Show older')).toBeTruthy()
    await fireEvent.press(older()!)
    await waitFor(() => expect(listed()).toEqual(['n5', 'n4', 'n3']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 2, kind: [] })
    await fireEvent.press(older()!)
    await waitFor(() => expect(listed()).toEqual(['n5', 'n4', 'n3', 'n2']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 3, kind: [] })
    expect(older()).toBeNull()
  })

  it('keeps what it showed when older ones cannot be read, and asks for the same page again', async () => {
    mockList
      .mockResolvedValueOnce(pageOf(2, item('n2', null)))
      .mockResolvedValueOnce({ data: undefined })
      .mockResolvedValueOnce(pageOf(2, item('n1', null)))
    await render(<Notifications />)
    await fireEvent.press(await screen.findByTestId('notifications-older'))
    await waitFor(() => expect(mockList).toHaveBeenCalledTimes(2))
    expect(listed()).toEqual(['n2'])
    await fireEvent.press(older()!)
    await waitFor(() => expect(listed()).toEqual(['n2', 'n1']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 2, kind: [] })
  })

  it('starts from the newest again once other types are chosen, or all are read', async () => {
    mockKinds.mockResolvedValue({ data: [{ kind: 'a', label: 'A', channels: { inbox: { policy: 'mandatory' } } }] })
    mockReadAll.mockResolvedValue({ data: { marked: 1 } })
    mockList.mockImplementation(async ({ page }) => pageOf(2, item(`n${page}`, null)))
    await render(<Notifications />)
    await fireEvent.press(await screen.findByTestId('notifications-older'))
    await waitFor(() => expect(listed()).toEqual(['n1', 'n2']))
    await fireEvent.press(screen.getByTestId('notifications-read-all'))
    await waitFor(() => expect(listed()).toEqual(['n1']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, kind: [] })

    await fireEvent.press(older()!)
    await waitFor(() => expect(listed()).toEqual(['n1', 'n2']))
    await fireEvent.press(screen.getByTestId('notifications-types-open'))
    await fireEvent.press(screen.getByTestId('notifications-types-a'))
    await waitFor(() => expect(listed()).toEqual(['n1']))
    expect(mockList).toHaveBeenLastCalledWith({ page: 1, kind: ['a'] })
  })

  it('shows nothing of the types chosen when they cannot be read', async () => {
    mockKinds.mockResolvedValue({ data: [{ kind: 'a', label: 'A', channels: { inbox: { policy: 'mandatory' } } }] })
    mockList.mockResolvedValueOnce(pageOf(2, item('n1', null))).mockResolvedValueOnce({ data: undefined })
    await render(<Notifications />)
    await fireEvent.press(await screen.findByTestId('notifications-types-open'))
    await fireEvent.press(screen.getByTestId('notifications-types-a'))
    await waitFor(() => expect(listed()).toEqual([]))
    expect(older()).toBeNull()
  })

  it('does not update state after unmount', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => undefined)
    let resolve: (value: unknown) => void = () => undefined
    mockList.mockReturnValue(new Promise((r) => (resolve = r)))
    const { unmount } = await render(<Notifications />)
    await unmount()
    resolve({ data: { results: [item('n1', null)] } })
    await new Promise((r) => setTimeout(r, 0))
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })
})
