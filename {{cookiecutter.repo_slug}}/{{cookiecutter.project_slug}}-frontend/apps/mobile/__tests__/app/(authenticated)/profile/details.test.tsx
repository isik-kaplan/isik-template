import ProfileDetails from '@/app/(authenticated)/profile/details'
import { SUPPORTED_LANGUAGES } from '@/lib/i18n'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockMe = jest.fn()
const mockUpdateMe = jest.fn()
{%- if cookiecutter.profile_photo != "excluded" %}
const mockRemovePhoto = jest.fn()
{%- endif %}
jest.mock('@/lib/api', () => ({
{%- if cookiecutter.profile_photo != "excluded" %}
  getApi: () => ({
    me: () => mockMe(),
    updateMe: (...args: unknown[]) => mockUpdateMe(...args),
    removePhoto: () => mockRemovePhoto(),
  }),
{%- else %}
  getApi: () => ({ me: () => mockMe(), updateMe: (...args: unknown[]) => mockUpdateMe(...args) }),
{%- endif %}
}))
{%- if cookiecutter.profile_photo != "excluded" %}
jest.mock('@/lib/session', () => ({ sessionHeaders: async () => ({}) }))
{%- endif %}
const mockSetLanguage = jest.fn()
// Two languages, so there is something to choose between whatever this build speaks.
jest.mock('@/lib/i18n', () => ({
  ...jest.requireActual('@/lib/i18n'),
  SUPPORTED_LANGUAGES: ['en', 'tr'],
  // The offered ones are the shipped ones here: what each test leaves in the list above.
  offeredLanguages: () => jest.requireMock('@/lib/i18n').SUPPORTED_LANGUAGES,
  setLanguage: (language: string) => mockSetLanguage(language),
}))

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    Link: ({ children, href, testID }: { children: unknown; href: string; testID?: string }) => (
      <Text testID={testID} accessibilityHint={href}>
        {children}
      </Text>
    ),
  }
})

// The mock's own list, changed in place by a test that needs one language.
const languages = SUPPORTED_LANGUAGES as unknown as string[]

const ME = { id: 'u1', email: 'jane@test.test', username: '', first_name: 'Jane', last_name: '', language: '' }

const answer = (data: unknown, status = 200, etag: string | null = '"v1"') => ({
  data: status < 300 ? data : undefined,
  response: new Response(null, { status, headers: etag ? { ETag: etag } : {} }),
})

async function opened(me: Record<string, unknown> | null = ME, etag: string | null = '"v1"') {
  mockMe.mockResolvedValue(
    me ? answer(me, 200, etag) : { data: undefined, response: new Response(null, { status: 503 }) }
  )
  const view = await render(<ProfileDetails />)
  if (me) await waitFor(() => expect(screen.getByTestId('profile-details-email').props.children).toBe(me.email))
  return view
}

describe('ProfileDetails', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    languages.splice(0, languages.length, 'en', 'tr')
    process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'full_with_optional_username'
  })
  afterAll(() => {
    delete process.env.EXPO_PUBLIC_NAME_REQUIREMENT
  })

  it('shows the email and the names, an empty one as not set, and no username row without a handle', async () => {
    await opened()

    expect(screen.getByTestId('profile-details-heading').props.children).toBe('Account details')
    expect(screen.getByTestId('profile-details-first-name').props.children).toBe('Jane')
    expect(screen.getByTestId('profile-details-last-name').props.children).toBe('Not set')
    expect(screen.queryByTestId('profile-details-username-row')).toBeNull()
  })

  it('shows the handle once there is one', async () => {
    await opened({ ...ME, username: 'jane' })

    expect(screen.getByTestId('profile-details-username').props.children).toBe('jane')
  })

  it('leaves the full names out where this project never asks for them', async () => {
    process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'username_only'
    await opened()

    expect(screen.queryByTestId('profile-details-first-name-row')).toBeNull()
  })

  it('offers no editing when nothing is left to change, or when the read carried no version', async () => {
    process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'username_only'
    const view = await opened({ ...ME, username: 'jane' })
    expect(screen.queryByTestId('profile-details-edit')).toBeNull()
    await view.unmount()

    process.env.EXPO_PUBLIC_NAME_REQUIREMENT = 'full_only'
    await opened(ME, null)
    expect(screen.queryByTestId('profile-details-edit')).toBeNull()
  })

  it('shows nothing of an account it could not read', async () => {
    await opened(null)

    expect(screen.getByTestId('profile-details-email').props.children).toBeUndefined()
    expect(screen.queryByTestId('profile-details-language-row')).toBeNull()
  })

  it('saves the names still editable, against the version it read, and shows what was saved', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer({ ...ME, first_name: 'Ada', username: 'ada' }, 200, '"v2"'))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    expect(screen.getByTestId('first-name-input').props.value).toBe('Jane')
    await fireEvent.changeText(screen.getByTestId('first-name-input'), 'Ada')
    await fireEvent.changeText(screen.getByTestId('username-input'), 'ada')
    await fireEvent.press(screen.getByTestId('profile-details-save'))

    const [change, headers] = mockUpdateMe.mock.calls[0]
    expect(change).toEqual({ first_name: 'Ada', last_name: '', username: 'ada' })
    expect(headers['If-Match']).toBe('"v1"')
    expect(headers['Idempotency-Key']).toEqual(expect.any(String))
    await waitFor(() => expect(screen.getByTestId('profile-details-first-name').props.children).toBe('Ada'))
    expect(screen.getByTestId('profile-details-username').props.children).toBe('ada')
  })

  it('starts the form empty for an account with no names or handle on file', async () => {
    await opened({ id: 'u1', email: 'jane@test.test', username: null })

    await fireEvent.press(screen.getByTestId('profile-details-edit'))

    expect(screen.getByTestId('first-name-input').props.value).toBe('')
    expect(screen.getByTestId('last-name-input').props.value).toBe('')
    expect(screen.getByTestId('username-input').props.value).toBe('')
  })

  it('never sends a handle already chosen', async () => {
    await opened({ ...ME, username: 'jane' })
    mockUpdateMe.mockResolvedValue(answer(ME))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    expect(screen.queryByTestId('username-input')).toBeNull()
    await fireEvent.press(screen.getByTestId('profile-details-save'))

    expect(mockUpdateMe.mock.calls[0][0]).toEqual({ first_name: 'Jane', last_name: '' })
  })

  it('says it is saving while the save is out', async () => {
    await opened()
    mockUpdateMe.mockReturnValue(new Promise(() => {}))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('profile-details-save'))

    await waitFor(() => expect(screen.getByTestId('profile-details-save-label').props.children).toBe('Saving…'))
    expect(screen.getByTestId('profile-details-save').props.accessibilityState.disabled).toBe(true)
  })

  it('keeps the form open with an error when the save is refused', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer(undefined, 400))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))

    expect(screen.getByTestId('profile-details-error').props.children).toBe('Could not save your details.')
    expect(screen.getByTestId('first-name-input')).toBeTruthy()
  })

  it('reads the account afresh when it was changed elsewhere since', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer(undefined, 412))
    mockMe.mockResolvedValue(answer({ ...ME, first_name: 'Grace' }, 200, '"v3"'))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))
    await fireEvent.press(screen.getByTestId('profile-details-cancel'))

    expect(screen.getByTestId('profile-details-first-name').props.children).toBe('Grace')
    expect(screen.getByTestId('profile-details-error').props.children).toBe(
      'Your details were changed somewhere else. Here they are now - change them again from here.'
    )
  })

  it('puts the form away unsaved on cancel', async () => {
    await opened()

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.changeText(screen.getByTestId('first-name-input'), 'Ada')
    await fireEvent.press(screen.getByTestId('profile-details-cancel'))

    expect(mockUpdateMe).not.toHaveBeenCalled()
    expect(screen.getByTestId('profile-details-first-name').props.children).toBe('Jane')
  })

  it('marks the language spoken, the first when none is saved', async () => {
    const view = await opened()
    expect(screen.getByTestId('language-en').props.accessibilityState.selected).toBe(true)
    expect(screen.getByTestId('language-tr').props.accessibilityState.selected).toBeFalsy()
    expect(screen.getByText('TR')).toBeTruthy()
    await view.unmount()

    await opened({ ...ME, language: 'tr' })
    expect(screen.getByTestId('language-tr').props.accessibilityState.selected).toBe(true)
  })

  it('saves a language chosen whatever the version, and speaks it once saved', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer({ ...ME, language: 'tr' }))

    await fireEvent.press(screen.getByTestId('language-tr'))

    const [change, headers] = mockUpdateMe.mock.calls[0]
    expect(change).toEqual({ language: 'tr' })
    expect(headers['If-Match']).toBe('*')
    expect(mockSetLanguage).toHaveBeenCalledWith('tr')
    expect(screen.getByTestId('language-tr').props.accessibilityState.selected).toBe(true)
  })

  it('keeps speaking the language it had when the choice is not saved', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer(undefined, 503))

    await fireEvent.press(screen.getByTestId('language-tr'))

    expect(mockSetLanguage).not.toHaveBeenCalled()
    expect(screen.getByTestId('profile-details-error').props.children).toBe('Could not save your details.')
  })

  it('shows nothing it hears after the screen has gone', async () => {
    let read: (value: unknown) => void = () => undefined
    mockMe.mockReturnValue(new Promise((settle) => (read = settle)))
    const view = await render(<ProfileDetails />)
    await view.unmount()
    read(answer(ME))
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('profile-details-first-name')).toBeNull()
  })

  it('drops a save answered after the screen has gone', async () => {
    const view = await opened()
    let saved: (value: unknown) => void = () => undefined
    mockUpdateMe.mockReturnValue(new Promise((settle) => (saved = settle)))
    // Not awaited: the save stays out until the screen has gone.
    fireEvent.press(screen.getByTestId('language-tr'))
    await waitFor(() => expect(mockUpdateMe).toHaveBeenCalled())
    await view.unmount()
    saved(answer({ ...ME, language: 'tr' }))
    await new Promise((settle) => setTimeout(settle, 0))

    expect(mockSetLanguage).not.toHaveBeenCalled()
  })

{%- if cookiecutter.profile_photo != "excluded" %}

  it('saves the names against the version a photo just changed left, showing them without it', async () => {
    process.env.EXPO_PUBLIC_API_ORIGIN = 'http://api.example.test'
    await opened({ ...ME, photo: '/photo?v=1', photos_on: true })
    mockRemovePhoto.mockResolvedValue(answer({ ...ME, photo: null, photos_on: true }, 200, '"v2"'))
    mockUpdateMe.mockResolvedValue(answer(ME))

    await fireEvent.press(screen.getByTestId('profile-photo-remove'))
    expect(screen.getByText('Add a photo')).toBeTruthy()
    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))

    expect(mockUpdateMe.mock.calls[0][1]['If-Match']).toBe('"v2"')
  })

  it('offers no photo while photos are off, or with no version to change it against', async () => {
    const view = await opened({ ...ME, photos_on: false })
    expect(screen.queryByTestId('profile-photo')).toBeNull()
    await view.unmount()

    await opened({ ...ME, photos_on: true }, null)
    expect(screen.queryByTestId('profile-photo')).toBeNull()
  })
{%- endif %}

  it('links to the account history', async () => {
    await opened()

    expect(screen.getByTestId('profile-history-link').props.accessibilityHint).toBe('/profile/history')
    expect(screen.getByText('Account history')).toBeTruthy()
  })

  it('styles the screen, the heading and each row', async () => {
    await opened({ ...ME, username: 'jane' })

    expect(screen.getByTestId('profile-details').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('profile-details-heading').props.style).toEqual(look.heading(LIGHT))
    for (const row of ['username', 'email', 'first-name', 'last-name', 'language']) {
      expect(screen.getByTestId(`profile-details-${row}-row`).props.style).toEqual(look.row(LIGHT))
    }
  })

  it('labels each row and action', async () => {
    await opened({ ...ME, username: 'jane' })

    for (const [row, label] of [
      ['username', 'Username'],
      ['email', 'Email'],
      ['first-name', 'First name'],
      ['last-name', 'Last name'],
      ['language', 'Language'],
    ]) {
      expect(within(screen.getByTestId(`profile-details-${row}-row`)).getByText(label)).toBeTruthy()
    }
    expect(within(screen.getByTestId('profile-details-edit')).getByText('Edit names')).toBeTruthy()

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    expect(screen.getByTestId('profile-details-save-label').props.children).toBe('Save')
    expect(within(screen.getByTestId('profile-details-cancel')).getByText('Cancel')).toBeTruthy()
  })

  it('offers no language choice when this build speaks only one', async () => {
    languages.splice(1)
    await opened()

    expect(screen.queryByTestId('profile-details-language-row')).toBeNull()
  })

  it('lays the languages out in a wrapping row', async () => {
    await opened()

    expect(screen.getByTestId('profile-details-languages').props.style).toEqual({
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
    })
  })

  it('can save again after a refused save, and clears the error while it does', async () => {
    await opened()
    mockUpdateMe.mockResolvedValueOnce(answer(undefined, 400))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))
    expect(screen.getByTestId('profile-details-save-label').props.children).toBe('Save')
    expect(screen.getByTestId('profile-details-save').props.accessibilityState.disabled).toBe(false)

    mockUpdateMe.mockReturnValue(new Promise(() => {}))
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('profile-details-save'))
    await waitFor(() => expect(screen.queryByTestId('profile-details-error')).toBeNull())
  })

  it('saves the next change against the version the last save returned', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer(ME, 200, '"v2"'))

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))
    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))

    expect(mockUpdateMe.mock.calls[1][1]['If-Match']).toBe('"v2"')
  })

  it('keeps showing the account when the fresh read after a conflict fails', async () => {
    await opened()
    mockUpdateMe.mockResolvedValue(answer(undefined, 412))
    mockMe.mockResolvedValue({ data: undefined, response: new Response(null, { status: 503 }) })

    await fireEvent.press(screen.getByTestId('profile-details-edit'))
    await fireEvent.press(screen.getByTestId('profile-details-save'))
    await fireEvent.press(screen.getByTestId('profile-details-cancel'))

    expect(screen.getByTestId('profile-details-email').props.children).toBe(ME.email)
    expect(screen.getByTestId('profile-details-edit')).toBeTruthy()
  })
})
