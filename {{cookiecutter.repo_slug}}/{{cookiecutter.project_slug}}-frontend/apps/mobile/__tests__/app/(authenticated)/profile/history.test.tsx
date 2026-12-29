import ProfileHistory from '@/app/(authenticated)/profile/history'
import { look, themeOf } from '@/theme'

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockMe = jest.fn()
const mockHistory = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({ me: () => mockMe(), userHistory: (...args: unknown[]) => mockHistory(...args) }),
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

const page = (results: unknown[], totalPages = 1) => ({ data: { results, total_pages: totalPages } })

async function opened() {
  const view = await render(<ProfileHistory />)
  await waitFor(() => expect(mockHistory).toHaveBeenCalled())
  return view
}

describe('ProfileHistory', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockMe.mockResolvedValue({ data: { id: 'u1' } })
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
    expect(screen.getByTestId('history-when-user-1').props.children).toBe(
      new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date('2027-01-02T12:30:00Z')
      )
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
    await fireEvent.press(screen.getByTestId('profile-history-types-open'))
    await fireEvent.press(screen.getByTestId('profile-history-types-email'))

    await waitFor(() =>
      expect(screen.getByTestId('profile-history-empty').props.children).toBe('Nothing of these types.')
    )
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

  it('styles the screen, the heading and each event', async () => {
    mockHistory.mockResolvedValue(page([event(11)]))
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-user-11')).toBeTruthy())
    expect(screen.getByTestId('profile-history').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('profile-history-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('history-user-11').props.style).toEqual(look.row(LIGHT))
    expect(screen.getByTestId('history-details-user-11').props.style).toEqual({ flex: 1, gap: 2 })
  })
})
