import { InvitedAsNotice } from '@/components/InvitedAsNotice'

import { render, screen, waitFor } from '@testing-library/react-native'

const mockCarriedInvitation = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ carriedInvitation: () => mockCarriedInvitation() }) }))

describe('InvitedAsNotice', () => {
  beforeEach(() => jest.clearAllMocks())

  it('names the address an invitation sent to one alone must sign up with', async () => {
    mockCarriedInvitation.mockResolvedValue({ data: { carried: true, email: 'new@example.test' } })

    await render(<InvitedAsNotice />)

    await waitFor(() =>
      expect(screen.getByTestId('invited-as-notice').props.children).toBe(
        'Your invitation was sent to new@example.test. Sign up with that address.'
      )
    )
  })

  it.each([
    ['no invitation is carried', { data: { carried: false, email: null } }],
    ['the invitation is bound to no address', { data: { carried: true, email: null } }],
    ['the server could not say', { data: undefined }],
  ])('says nothing when %s', async (_, answer) => {
    mockCarriedInvitation.mockResolvedValue(answer)

    await render(<InvitedAsNotice />)

    await waitFor(() => expect(mockCarriedInvitation).toHaveBeenCalled())
    expect(screen.queryByTestId('invited-as-notice')).toBeNull()
  })

  it('ignores an answer that comes after it has gone', async () => {
    let settle: (value: unknown) => void = () => undefined
    mockCarriedInvitation.mockReturnValue(new Promise((resolve) => (settle = resolve)))
    const view = await render(<InvitedAsNotice />)
    await view.unmount()

    settle({ data: { carried: true, email: 'new@example.test' } })
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(screen.queryByTestId('invited-as-notice')).toBeNull()
  })
})
