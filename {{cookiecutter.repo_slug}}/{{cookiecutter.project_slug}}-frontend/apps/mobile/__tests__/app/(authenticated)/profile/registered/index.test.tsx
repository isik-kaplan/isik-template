import RegisteredApplications from '@/app/(authenticated)/profile/registered/index'
import i18n from '@/lib/i18n'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'

const mockPush = jest.fn()
jest.mock('expo-router', () => ({ router: { push: (...args: unknown[]) => mockPush(...args), back: jest.fn() } }))
const mockApplications = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ oauthApplications: () => mockApplications() }) }))

describe('RegisteredApplications', () => {
  beforeEach(() => jest.clearAllMocks())

  it('lists each with where it stands, and opens one', async () => {
    mockApplications.mockResolvedValue({
      data: {
        results: [
          { id: 7, name: 'Reader', approval: 'approved' },
          { id: 8, name: 'Writer', approval: 'pending' },
        ],
      },
    })
    await render(<RegisteredApplications />)

    await waitFor(() => expect(screen.getByText('Reader')).toBeTruthy())
    expect(screen.getAllByText(/./).map((node) => node.props.children)).toEqual([
      'Back',
      'Your apps',
      'Register an app so its users can sign in with their account here, and let it act for them if they agree.',
      'Reader',
      'Approved',
      'Writer',
      'Waiting for approval',
      'Register an app',
    ])
    expect(screen.getByTestId('registered-application-7-approval').props.children).toBe('Approved')
    expect(screen.getByTestId('registered-application-8-approval').props.children).toBe('Waiting for approval')
    expect(screen.queryByTestId('registered-applications-empty')).toBeNull()
    expect(screen.queryByTestId('registered-applications-error')).toBeNull()
    await fireEvent.press(screen.getByTestId('registered-application-8'))
    expect(mockPush).toHaveBeenCalledWith('/profile/registered/8')
  })

  it('reads them again in a language the phone switches to', async () => {
    mockApplications.mockResolvedValue({ data: { results: [] } })
    await render(<RegisteredApplications />)
    await waitFor(() => expect(mockApplications).toHaveBeenCalledTimes(1))

    await act(() => i18n.changeLanguage('de'))

    await waitFor(() => expect(mockApplications).toHaveBeenCalledTimes(2))
    await act(() => i18n.changeLanguage('en'))
  })

  it('says there is none once it knows, not before, and leads to registering one', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockApplications.mockReturnValue(new Promise((settle) => (answer = settle)))
    await render(<RegisteredApplications />)
    expect(screen.queryByTestId('registered-applications-empty')).toBeNull()
    expect(screen.queryByTestId('register-application-link')).toBeNull()

    answer({ data: {} })

    await waitFor(() =>
      expect(screen.getByTestId('registered-applications-empty').props.children).toBe('You have not registered an app.')
    )
    await fireEvent.press(screen.getByText('Register an app'))
    expect(mockPush).toHaveBeenCalledWith('/profile/registered/new')
  })

  it.each([
    [{ detail: 'You cannot register applications here.' }, 'You cannot register applications here.'],
    [undefined, "Your apps couldn't be loaded. Try again in a moment."],
  ])('says why they are not listed: %j', async (error, said) => {
    mockApplications.mockResolvedValue({ error })
    await render(<RegisteredApplications />)

    await waitFor(() => expect(screen.getByTestId('registered-applications-error').props.children).toBe(said))
    expect(screen.queryByTestId('registered-applications-empty')).toBeNull()
    expect(screen.queryByTestId('register-application-link')).toBeNull()
  })
})
