import ProfileHistory from '@/app/(authenticated)/profile/history'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockMe = jest.fn()
const mockHistory = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({ me: () => mockMe(), userHistory: (...args: unknown[]) => mockHistory(...args) }),
}))

const event = (id: number, more: Record<string, unknown> = {}) => ({
  event_id: id,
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

    expect(mockHistory).toHaveBeenCalledWith('u1', { page: 1 })
    expect(screen.getByTestId('profile-history-heading').props.children).toBe('Account history')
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

  it('says what was done and when, in UTC', async () => {
    mockHistory.mockResolvedValue(page([event(1, { action: 'insert' })]))
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-action-1').props.children).toBe('Account created'))
    expect(screen.getByTestId('history-when-1').props.children).toBe('Jan 2, 2027, 12:30 PM')
    expect(screen.queryByTestId('profile-history-empty')).toBeNull()
  })

  it('names the fields an update changed, labelled, leaving out bookkeeping', async () => {
    mockHistory.mockResolvedValue(
      page([event(2, { changes: { first_name: ['', 'Ada'], updated_at: ['a', 'b'], nickname: ['', 'x'] } })])
    )
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-fields-2').props.children).toBe('First name, nickname'))
  })

  it('names no fields for an update that changed only bookkeeping, nor for anything but an update', async () => {
    mockHistory.mockResolvedValue(
      page([event(3, { changes: { updated_at: ['a', 'b'] } }), event(4, { action: 'insert', changes: { email: 1 } })])
    )
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-3')).toBeTruthy())
    expect(screen.queryByTestId('history-fields-3')).toBeNull()
    expect(screen.queryByTestId('history-fields-4')).toBeNull()
  })

  it('keeps an action it has no label for as it came', async () => {
    mockHistory.mockResolvedValue(page([event(5, { action: 'merge' })]))
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-action-5').props.children).toBe('merge'))
  })
{%- if cookiecutter.impersonation != "excluded" %}

  it('says when support made the change', async () => {
    mockHistory.mockResolvedValue(page([event(6, { support_by: 'Grace' }), event(7)]))
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-support-6').props.children).toBe('By Grace, from support'))
    expect(screen.queryByTestId('history-support-7')).toBeNull()
  })
{%- endif %}

  it('shows older events below on request, until the last page', async () => {
    mockHistory.mockResolvedValueOnce(page([event(8)], 2)).mockResolvedValueOnce(page([event(9)], 2))
    await opened()

    expect(within(await screen.findByTestId('profile-history-more')).getByText('Show older')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-history-more'))

    await waitFor(() => expect(screen.getByTestId('history-9')).toBeTruthy())
    expect(mockHistory).toHaveBeenLastCalledWith('u1', { page: 2 })
    expect(screen.getByTestId('history-8')).toBeTruthy()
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

    expect(screen.queryByTestId('history-10')).toBeNull()
  })

  it('styles the screen, the heading and each event', async () => {
    mockHistory.mockResolvedValue(page([event(11)]))
    await opened()

    await waitFor(() => expect(screen.getByTestId('history-11')).toBeTruthy())
    expect(screen.getByTestId('profile-history').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('profile-history-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('history-11').props.style).toEqual(look.row(LIGHT))
    expect(screen.getByTestId('history-details-11').props.style).toEqual({ flex: 1, gap: 2 })
  })
})
