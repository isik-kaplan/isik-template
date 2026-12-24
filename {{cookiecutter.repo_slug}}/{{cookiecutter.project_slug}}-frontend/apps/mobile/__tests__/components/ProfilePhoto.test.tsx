import { ProfilePhoto } from '@/components'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { launchImageLibraryAsync } from 'expo-image-picker'

const mockSetPhoto = jest.fn()
const mockRemovePhoto = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    setPhoto: (...args: unknown[]) => mockSetPhoto(...args),
    removePhoto: (...args: unknown[]) => mockRemovePhoto(...args),
  }),
}))
const mockSessionHeaders = jest.fn()
jest.mock('@/lib/session', () => ({ sessionHeaders: () => mockSessionHeaders() }))
const picker = launchImageLibraryAsync as jest.Mock

const PATH = '/v0/users/u1/photo/?v=p1'
const ME = { id: 'u1', email: 'jane@test.test', username: 'jane', first_name: 'Jane', last_name: 'Doe', photo: null }
const WITH = { ...ME, photo: PATH }

const answer = (data: unknown, etag = '"v2"') => ({
  data,
  response: new Response(null, { status: 200, headers: { ETag: etag } }),
})
const refusal = (status: number, error?: unknown) => ({
  error,
  response: new Response(null, { status, headers: { ETag: '"v3"' } }),
})

const onSaved = jest.fn()
const opened = (me: object = ME) => render(<ProfilePhoto me={me as never} etag={'"v1"'} onSaved={onSaved} />)
const problem = () => screen.queryByTestId('profile-photo-error')?.props.children

describe('ProfilePhoto', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.EXPO_PUBLIC_API_ORIGIN = 'http://api.example.test'
    mockSessionHeaders.mockResolvedValue({ 'X-Session-Token': 'token' })
    picker.mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///me.jpg' }] })
  })

  it('offers somebody without one to add it, and nothing to remove', async () => {
    await opened()

    expect(screen.getByText('Add a photo')).toBeTruthy()
    expect(screen.queryByTestId('profile-photo-image')).toBeNull()
    expect(screen.queryByTestId('profile-photo-remove')).toBeNull()
    expect(screen.getByTestId('profile-photo').props.style).toEqual({
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 12,
    })
  })

  it('loads the photo there as this session, said to be of them', async () => {
    await opened(WITH)

    const image = await screen.findByTestId('profile-photo-image')
    expect(image.props.source).toEqual({
      uri: `http://api.example.test${PATH}`,
      headers: { 'X-Session-Token': 'token' },
    })
    expect(image.props.accessible).toBe(true)
    expect(screen.getByRole('image', { name: 'Photo of Jane Doe' })).toBeTruthy()
    expect(image.props.style).toEqual({ width: 64, height: 64, borderRadius: 8 })
    expect(screen.getByText('Change photo')).toBeTruthy()
    expect(screen.getByText('Remove photo')).toBeTruthy()
  })

  it('asks for no photo before it knows whose session this is', async () => {
    mockSessionHeaders.mockReturnValue(new Promise(() => {}))
    await opened(WITH)

    expect(screen.queryByTestId('profile-photo-image')).toBeNull()
    expect(screen.getByText('Change photo')).toBeTruthy()
  })

  it('shows no photo while the keychain is locked', async () => {
    mockSessionHeaders.mockRejectedValue(new Error('locked'))
    await opened(WITH)

    expect(screen.queryByTestId('profile-photo-image')).toBeNull()
    expect(screen.getByText('Change photo')).toBeTruthy()
  })

  it('sends the square picked against the version read, and hands on what came back', async () => {
    mockSetPhoto.mockResolvedValue(answer(WITH))
    await opened()

    await fireEvent.press(screen.getByTestId('profile-photo-pick'))

    expect(picker).toHaveBeenCalledWith({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 })
    const [file, headers] = mockSetPhoto.mock.calls[0]
    expect(file.uri).toBe('file:///me.jpg')
    expect(headers['If-Match']).toBe('"v1"')
    expect(headers['Idempotency-Key']).toEqual(expect.any(String))
    expect(onSaved).toHaveBeenCalledWith(WITH, '"v2"')
    expect(problem()).toBeUndefined()
  })

  it('sends nothing when the picker is closed', async () => {
    picker.mockResolvedValue({ canceled: true, assets: null })
    await opened()

    await fireEvent.press(screen.getByTestId('profile-photo-pick'))

    expect(mockSetPhoto).not.toHaveBeenCalled()
  })

  it('removes the photo against the version read', async () => {
    mockRemovePhoto.mockResolvedValue(answer(ME))
    await opened(WITH)

    await fireEvent.press(screen.getByTestId('profile-photo-remove'))

    expect(mockRemovePhoto.mock.calls[0][0]['If-Match']).toBe('"v1"')
    expect(onSaved).toHaveBeenCalledWith(ME, '"v2"')
  })

  it.each([
    [400, { photo: [{ code: 'too_big' }] }, 'That picture is too big: 10 MB at most.'],
    [413, undefined, 'That picture is too big: 10 MB at most.'],
    [
      400,
      { photo: [{ code: 'too_many_pixels' }] },
      'That picture has too many pixels. Save a smaller copy and pick that.',
    ],
    [400, { photo: [{ code: 'not_an_image' }] }, "That isn't a picture we can use. Pick a JPEG, PNG or WebP."],
    [400, { photo: [{ code: 'empty' }] }, "Couldn't change your photo - try again."],
    [400, { current: ME }, "Couldn't change your photo - try again."],
    [412, undefined, "Couldn't change your photo - try again."],
    [412, { current: null }, "Couldn't change your photo - try again."],
    [503, undefined, "Couldn't change your photo - try again."],
  ])('says in words why it was refused: %s %j', async (status, error, words) => {
    mockSetPhoto.mockResolvedValue(refusal(status, error))
    await opened()

    await fireEvent.press(screen.getByTestId('profile-photo-pick'))

    expect(problem()).toBe(words)
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(onSaved).not.toHaveBeenCalled()
    expect(screen.getByTestId('profile-photo-pick').props.accessibilityState.disabled).toBeFalsy()
  })

  it('hands on the account as it is now when it was changed somewhere else, and says so', async () => {
    mockSetPhoto.mockResolvedValue(refusal(412, { current: WITH }))
    await opened()

    await fireEvent.press(screen.getByTestId('profile-photo-pick'))

    expect(onSaved).toHaveBeenCalledWith(WITH, '"v3"')
    expect(problem()).toBe('Your details were changed somewhere else. Here they are now - try again.')
  })

  it('holds both buttons and forgets the last problem while it works', async () => {
    mockRemovePhoto.mockResolvedValueOnce(refusal(503))
    await opened(WITH)
    await fireEvent.press(screen.getByTestId('profile-photo-remove'))
    expect(problem()).toBeTruthy()

    mockRemovePhoto.mockReturnValue(new Promise(() => {}))
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('profile-photo-remove'))

    await waitFor(() => expect(problem()).toBeUndefined())
    for (const each of ['pick', 'remove'])
      expect(screen.getByTestId(`profile-photo-${each}`).props.accessibilityState.disabled).toBe(true)
  })

  it('drops what it hears after the screen has gone', async () => {
    let heard: (value: unknown) => void = () => undefined
    let read: (value: unknown) => void = () => undefined
    mockSessionHeaders.mockReturnValue(new Promise((settle) => (read = settle)))
    mockRemovePhoto.mockReturnValue(new Promise((settle) => (heard = settle)))
    const view = await opened(WITH)
    // Not awaited: the answer stays out until the screen has gone.
    fireEvent.press(screen.getByTestId('profile-photo-remove'))
    await waitFor(() => expect(mockRemovePhoto).toHaveBeenCalled())
    await view.unmount()
    read({})
    heard(answer(ME))
    await new Promise((settle) => setTimeout(settle, 0))

    expect(onSaved).not.toHaveBeenCalled()
  })
})
