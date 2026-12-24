import ConnectDevice from '@/app/(authenticated)/profile/device'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'

jest.mock('expo-router', () => ({ router: { back: jest.fn() } }))
jest.mock('@{{ cookiecutter.repo_slug }}/brand/brand.json', () => ({ name: 'Brand' }))
const mockApi = {
  deviceAuthorization: jest.fn(),
  delegatableScopes: jest.fn(),
  approveDevice: jest.fn(),
  denyDevice: jest.fn(),
}
jest.mock('@/lib/api', () => ({ getApi: () => mockApi }))

const DEVICE = {
  user_code: 'BCDFGHJK',
  application_name: 'Tool',
  application_description: 'Does things.',
  scopes: ['openid', 'users:read'],
}
const answer = (status: number, body: object = {}, headers: Record<string, string> = {}) => ({
  ...body,
  response: new Response(null, { status, headers }),
})
const said = (testID: string) => screen.queryByTestId(testID)?.props.children
const texts = () => screen.getAllByText(/./).map((node) => node.props.children)
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
const type = (text: string) => fireEvent.changeText(screen.getByTestId('device-code'), text)
const disabled = (testID: string) => screen.getByTestId(testID).props.accessibilityState.disabled

async function found(more: object = {}) {
  mockApi.deviceAuthorization.mockResolvedValue(answer(200, { data: { ...DEVICE, ...more } }))
  const view = await render(<ConnectDevice />)
  await type('bcdf-ghjk')
  await press('device-find')
  return view
}

describe('ConnectDevice', () => {
  beforeEach(() => {
    Object.values(mockApi).forEach((each) => each.mockReset())
    mockApi.delegatableScopes.mockResolvedValue({ data: [{ name: 'users:read', label: 'Read people' }] })
  })

  it('looks up the letters of a code alone, and only once there are some', async () => {
    await render(<ConnectDevice />)
    expect(texts()).toEqual(['Back', 'Connect a device', 'Enter the code your device shows.', 'Continue'])
    const code = screen.getByTestId('device-code').props
    expect([code.accessibilityLabel, code.placeholder, code.autoCapitalize, code.autoCorrect]).toEqual([
      'Code',
      'Code',
      'characters',
      false,
    ])
    expect(disabled('device-find')).toBe(true)
    await type(' -/.. ')
    expect(disabled('device-find')).toBe(true)
    await type(' bcDF-2/../ ')
    expect(disabled('device-find')).toBe(false)
    mockApi.deviceAuthorization.mockReturnValue(new Promise(() => {}))
    // Not awaited: it never answers.
    press('device-find')
    await waitFor(() => expect(disabled('device-find')).toBe(true))
    expect(mockApi.deviceAuthorization).toHaveBeenCalledWith('bcDF2')
  })

  it.each([
    [404, { error: { detail: 'That code is wrong.' } }, {}, 'That code is wrong.'],
    [429, { error: { detail: 'Slow.' } }, { 'Retry-After': '5' }, 'Too many requests. Try again in 5 seconds.'],
    [503, {}, {}, "That code couldn't be checked. Try again in a moment."],
  ])('says why a code finds nothing: %s', async (status, body, headers, why) => {
    mockApi.deviceAuthorization.mockResolvedValue(answer(status, body, headers))
    await render(<ConnectDevice />)
    await type('BCDF')
    await press('device-find')
    expect(said('device-error')).toBe(why)
    expect(disabled('device-find')).toBe(false)
    expect(screen.queryByTestId('device-consent')).toBeNull()

    mockApi.deviceAuthorization.mockReturnValue(new Promise(() => {}))
    // Not awaited: it never answers.
    press('device-find')
    await waitFor(() => expect(disabled('device-find')).toBe(true))
    expect(said('device-error')).toBeUndefined()
  })

  it('says who asks and for what before letting it in', async () => {
    await found()
    expect(said('device-consent-heading')).toBe('Let Tool in?')
    expect(said('device-consent-intro')).toBe(
      'A device running Tool wants to use your Brand account. Only allow it if you started this yourself. It will be able to:'
    )
    expect(said('device-consent-description')).toBe('Does things.')
    expect(said('device-scope-openid')).toBe('• Know who you are')
    expect(said('device-scope-users:read')).toBe('• Read people')
    expect(said('device-consent-code')).toBe('Check that your device shows BCDFGHJK.')
    expect(texts().slice(-2)).toEqual(['Allow', 'Deny'])
    expect(said('device-error')).toBeUndefined()
    expect(mockApi.approveDevice).not.toHaveBeenCalled()

    mockApi.approveDevice.mockResolvedValue(answer(204))
    await press('device-allow')
    expect(mockApi.approveDevice).toHaveBeenCalledWith('BCDFGHJK', expect.any(String))
    expect(mockApi.denyDevice).not.toHaveBeenCalled()
    expect(said('device-answer')).toBe('Done. Go back to your device: it is signed in.')
    expect(screen.queryByTestId('device-allow')).toBeNull()
  })

  it('turns one away, and says nothing of what its owner never described', async () => {
    await found({ application_description: '' })
    expect(screen.queryByTestId('device-consent-description')).toBeNull()
    mockApi.denyDevice.mockResolvedValue(answer(204))
    await press('device-deny')
    expect(mockApi.denyDevice).toHaveBeenCalledWith('BCDFGHJK', expect.any(String))
    expect(mockApi.approveDevice).not.toHaveBeenCalled()
    expect(said('device-answer')).toBe('Turned away. The device was told no.')
  })

  it('says why an answer was not taken, and tries it again as the same one', async () => {
    await found()
    mockApi.approveDevice.mockResolvedValueOnce(answer(404, { error: { detail: 'Already answered.' } }))
    await press('device-allow')
    expect(said('device-error')).toBe('Already answered.')
    mockApi.approveDevice.mockResolvedValueOnce(answer(429))
    await press('device-allow')
    expect(said('device-error')).toBe('Too many requests. Wait a moment, then try again.')
    mockApi.denyDevice.mockResolvedValueOnce(answer(503))
    await press('device-deny')
    expect(said('device-error')).toBe('Could not answer the device. Start again on it.')
    const [first, again] = mockApi.approveDevice.mock.calls
    expect(first[1]).toBe(again[1])
    expect(mockApi.denyDevice.mock.calls[0][1]).not.toBe(first[1])

    mockApi.approveDevice.mockReturnValue(new Promise(() => {}))
    // Not awaited: it never answers.
    press('device-allow')
    await waitFor(() => expect(disabled('device-allow')).toBe(true))
    expect(disabled('device-deny')).toBe(true)
    expect(said('device-error')).toBeUndefined()
  })
})
