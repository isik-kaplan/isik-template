import Settings from '@/app/(authenticated)/profile/settings'
import { look, themeOf } from '@/theme'

import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native'

const LIGHT = themeOf('light')

const mockSettings = jest.fn()
const mockFeatures = jest.fn()
const mockChange = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    settings: () => mockSettings(),
    features: () => mockFeatures(),
    changeSetting: (...args: unknown[]) => mockChange(...args),
  }),
}))

const setting = (name: string, more: Record<string, unknown> = {}) => ({
  name,
  label: null,
  description: '',
  type: 'int',
  value: 5,
  origin: 'own',
  forced_reason: '',
  may_change: true,
  ...more,
})

const read = (data: unknown, etag: string | null = '"v1"') => ({
  data,
  response: new Response(null, { headers: etag ? { ETag: etag } : {} }),
})

const saved = (data: unknown, etag = '"v2"') => ({
  data,
  error: undefined,
  response: new Response(null, { status: 200, headers: { ETag: etag } }),
})

const refused = (status: number, error: unknown = {}) => ({
  data: undefined,
  error,
  response: new Response(null, { status }),
})

async function opened(
  settings: unknown[] | undefined,
  features: unknown[] | undefined = [],
  etag: string | null = '"v1"'
) {
  mockSettings.mockResolvedValue(read(settings, etag))
  mockFeatures.mockResolvedValue({ data: features })
  const view = await render(<Settings />)
  await waitFor(() => expect(screen.getByTestId('features-heading')).toBeTruthy())
  await waitFor(() => expect(mockFeatures).toHaveBeenCalled())
  return view
}

describe('Settings', () => {
  beforeEach(() => jest.clearAllMocks())

  it('names each setting by label or name, with its description and why it is what it is', async () => {
    await opened([
      setting('quota', { label: 'Quota', description: 'How much.', origin: 'forced', forced_reason: 'Policy' }),
      setting('plain'),
    ])

    expect(screen.getByTestId('settings-heading').props.children).toBe('Your settings')
    expect(screen.getByTestId('setting-quota-label').props.children).toBe('Quota')
    expect(screen.getByText('How much.')).toBeTruthy()
    expect(screen.getByTestId('setting-quota-why').props.children).toBe('Set by staff: Policy')
    expect(screen.getByTestId('setting-plain-label').props.children).toBe('plain')
    expect(screen.queryByTestId('setting-plain-why')).toBeNull()
  })

  it('shows nothing it cannot read', async () => {
    await opened(undefined, null as never)

    expect(screen.queryAllByTestId(/^setting-/)).toEqual([])
    expect(screen.getByTestId('features-none').props.children).toBe('No extra features.')
  })

  it('offers the choices of a choice, the one set marked, and saves the one picked against the version read', async () => {
    const choices = [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta' },
    ]
    await opened([setting('mode', { type: 'str', value: 'a', choices })])
    mockChange.mockResolvedValue(saved(setting('mode', { type: 'str', value: 'b', choices })))

    expect(screen.getByTestId('setting-mode-a').props.accessibilityState.selected).toBe(true)
    await fireEvent.press(screen.getByTestId('setting-mode-b'))

    expect(mockChange).toHaveBeenCalledWith('mode', { type: 'str', value: 'b' }, { 'If-Match': '"v1"' })
    expect(screen.getByTestId('setting-mode-b').props.accessibilityState.selected).toBe(true)
  })

  it('offers on, off and None for a bool that may be None', async () => {
    await opened([setting('beta', { type: 'bool_or_null', value: null, null_label: 'Default' })])
    mockChange.mockResolvedValue(saved(setting('beta', { type: 'bool_or_null', value: true, null_label: 'Default' })))

    expect(screen.getByTestId('setting-beta-null').props.accessibilityState.selected).toBe(true)
    await fireEvent.press(screen.getByTestId('setting-beta-true'))

    expect(mockChange.mock.calls[0][1]).toEqual({ type: 'bool_or_null', value: true })
  })

  it('switches a bool, leaving the other settings as they were', async () => {
    await opened([setting('dark', { type: 'bool', value: false, label: 'Dark' }), setting('quota')])
    mockChange.mockResolvedValue(saved(setting('dark', { type: 'bool', value: true })))

    expect(screen.getByTestId('setting-dark').props.accessibilityLabel).toBe('Dark')
    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)

    expect(mockChange.mock.calls[0][1]).toEqual({ type: 'bool', value: true })
    expect(screen.getByTestId('setting-dark').props.value).toBe(true)
    expect(screen.getByTestId('setting-quota').props.value).toBe('5')
  })

  it('saves a number typed, as a number, and puts the draft away once saved', async () => {
    await opened([setting('quota')])
    mockChange.mockResolvedValue(saved(setting('quota', { value: 7 })))

    expect(screen.getByTestId('setting-quota').props.value).toBe('5')
    expect(screen.getByTestId('setting-quota').props.keyboardType).toBe('numeric')
    expect(screen.queryByTestId('setting-quota-save')).toBeNull()
    await fireEvent.changeText(screen.getByTestId('setting-quota'), '7')
    await fireEvent.press(screen.getByTestId('setting-quota-save'))

    expect(mockChange.mock.calls[0][1]).toEqual({ type: 'int', value: 7 })
    expect(screen.getByTestId('setting-quota').props.value).toBe('7')
    expect(screen.queryByTestId('setting-quota-save')).toBeNull()
  })

  it('shows the value the server kept, not the one typed', async () => {
    await opened([setting('quota')])
    mockChange.mockResolvedValue(saved(setting('quota', { value: 6 })))

    await fireEvent.changeText(screen.getByTestId('setting-quota'), '7')
    await fireEvent.press(screen.getByTestId('setting-quota-save'))

    expect(screen.getByTestId('setting-quota').props.value).toBe('6')
    expect(screen.queryByTestId('setting-quota-save')).toBeNull()
  })

  it('types text as text', async () => {
    await opened([setting('motto', { type: 'str', value: 'hi' })])

    expect(screen.getByTestId('setting-motto').props.keyboardType).toBe('default')
  })

  it('reads None in the field itself, and drops what was typed over it', async () => {
    await opened([setting('cap', { type: 'int_or_null', value: null, null_label: 'No limit' })])

    const field = () => screen.getByTestId('setting-cap').props
    expect([field().value, field().placeholder]).toEqual(['', 'No limit'])
    expect(screen.queryByTestId('setting-cap-clear')).toBeNull()
    await fireEvent.changeText(screen.getByTestId('setting-cap'), '3')
    await fireEvent.press(screen.getByTestId('setting-cap-clear'))
    expect(field().value).toBe('')
    expect(screen.queryByTestId('setting-cap-save')).toBeNull()
    expect(mockChange).not.toHaveBeenCalled()
  })

  it.each([
    [{ type: 'int_or_null', value: 3, null_label: 'No limit' }, '7', { type: 'int_or_null', value: 7 }],
    [{ type: 'str', value: 'hi' }, '', { type: 'str', value: '' }],
  ])('takes what is typed for what it is: %j, %j', async (more, typed, sent) => {
    await opened([setting('cap', more)])
    mockChange.mockResolvedValue(saved(setting('cap', more)))

    await fireEvent.changeText(screen.getByTestId('setting-cap'), typed)
    await fireEvent.press(screen.getByTestId('setting-cap-save'))

    expect(mockChange.mock.calls[0][1]).toEqual(sent)
  })

  it('takes an emptied field for None where there may be none', async () => {
    await opened([setting('cap', { type: 'int_or_null', value: 3, null_label: 'No limit' })])
    mockChange.mockResolvedValue(saved(setting('cap', { type: 'int_or_null', value: null, null_label: 'No limit' })))

    await fireEvent.changeText(screen.getByTestId('setting-cap'), ' ')
    await fireEvent.press(screen.getByTestId('setting-cap-save'))

    expect(mockChange.mock.calls[0][1]).toEqual({ type: 'int_or_null', value: null })
  })

  it('sets a value that may be None back to None', async () => {
    await opened([setting('cap', { type: 'int_or_null', value: 3, null_label: 'No limit' })])
    mockChange.mockResolvedValue(saved(setting('cap', { type: 'int_or_null', value: null, null_label: 'No limit' })))

    await fireEvent.press(screen.getByTestId('setting-cap-clear'))

    expect(mockChange.mock.calls[0][1]).toEqual({ type: 'int_or_null', value: null })
    expect(screen.getByTestId('setting-cap').props.value).toBe('')
  })

  it('offers no change of a setting the person may not change', async () => {
    await opened([
      setting('cap', { type: 'int_or_null', value: null, null_label: 'No limit', may_change: false }),
      setting('quota', { type: 'int_or_null', value: 3, null_label: 'No limit', may_change: false }),
      setting('dark', { type: 'bool', value: true, may_change: false }),
    ])

    expect(screen.getByTestId('setting-cap').props.editable).toBe(false)
    expect(screen.queryByTestId('setting-quota-clear')).toBeNull()
    expect(screen.getByTestId('setting-quota').props.editable).toBe(false)
    expect(screen.getByTestId('setting-dark').props.disabled).toBe(true)
  })

  it('locks a setting while its change is being saved', async () => {
    await opened([setting('dark', { type: 'bool', value: false })])
    mockChange.mockReturnValue(new Promise(() => {}))

    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)

    await waitFor(() => expect(screen.getByTestId('setting-dark').props.disabled).toBe(true))
  })

  it('sends nothing when the read carried no version', async () => {
    await opened([setting('dark', { type: 'bool', value: false })], [], null)

    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)

    expect(mockChange).not.toHaveBeenCalled()
  })

  it('says what was wrong with a value refused, or why else it was refused, or that it could not save', async () => {
    await opened([setting('dark', { type: 'bool', value: false })])

    mockChange.mockResolvedValueOnce(refused(400, { value: ['Too big.'] }))
    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    expect(screen.getByTestId('settings-error').props.children).toBe('Too big.')

    mockChange.mockResolvedValueOnce(refused(403, { detail: 'Not yours.' }))
    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    expect(screen.getByTestId('settings-error').props.children).toBe('Not yours.')

    mockChange.mockResolvedValueOnce(refused(503, undefined))
    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    expect(screen.getByTestId('settings-error').props.children).toBe('That setting could not be saved.')
    expect(screen.getByTestId('setting-dark').props.value).toBe(false)
  })

  it('reads the settings afresh when they were changed elsewhere since', async () => {
    await opened([setting('dark', { type: 'bool', value: false })])
    mockChange.mockResolvedValue(refused(412))
    mockSettings.mockResolvedValue(read([setting('dark', { type: 'bool', value: true })], '"v3"'))

    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)

    await waitFor(() => expect(screen.getByTestId('setting-dark').props.value).toBe(true))
    expect(screen.getByTestId('settings-error').props.children).toBe(
      'Someone else changed this since you opened it. Here it is now.'
    )
  })

  it('lists the features held, and when the last grant of each ends', async () => {
    await opened(
      [],
      [
        { name: 'pro', label: 'Pro', held: true, grants: [{ expires_at: '2027-03-01T12:00:00Z' }] },
        { name: 'beta', label: null, held: true, grants: [{ expires_at: null }] },
        { name: 'gone', label: 'Gone', held: false, grants: [] },
      ]
    )

    expect(screen.getByText('Pro')).toBeTruthy()
    expect(screen.getByTestId('feature-pro-until').props.children).toBe('until Mar 1, 2027')
    expect(screen.getByText('beta')).toBeTruthy()
    expect(screen.queryByTestId('feature-beta-until')).toBeNull()
    expect(screen.queryByTestId('feature-gone')).toBeNull()
    expect(screen.queryByTestId('features-none')).toBeNull()
  })

  it('shows nothing it hears after the screen has gone', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockSettings.mockReturnValue(new Promise((settle) => (answer = settle)))
    mockFeatures.mockResolvedValue({ data: [] })
    const view = await render(<Settings />)
    await view.unmount()
    answer(read([setting('dark', { type: 'bool' })]))
    await new Promise((settle) => setTimeout(settle, 0))

    expect(screen.queryByTestId('setting-dark-row')).toBeNull()
  })

  it('drops a change answered after the screen has gone', async () => {
    const view = await opened([setting('dark', { type: 'bool', value: false })])
    let answer: (value: unknown) => void = () => undefined
    mockChange.mockReturnValue(new Promise((settle) => (answer = settle)))
    // Not awaited: the change stays out until the screen has gone.
    fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    await waitFor(() => expect(mockChange).toHaveBeenCalled())
    await view.unmount()
    answer(refused(412))
    await new Promise((settle) => setTimeout(settle, 0))

    expect(mockSettings).toHaveBeenCalledTimes(1)
  })

  it('styles the screen, the headings and each feature', async () => {
    await opened([], [{ name: 'pro', label: 'Pro', held: true, grants: [] }])

    expect(screen.getByTestId('settings').props.contentContainerStyle).toEqual(look.screen())
    expect(screen.getByTestId('settings-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('features-heading').props.style).toEqual(look.heading(LIGHT))
    expect(screen.getByTestId('feature-pro').props.style).toEqual(look.row(LIGHT))
  })

  it('marks only the choice set', async () => {
    const choices = [
      { value: 'a', label: 'Alpha' },
      { value: 'b', label: 'Beta' },
    ]
    await opened([setting('mode', { type: 'str', value: 'a', choices })])

    expect(screen.getByTestId('setting-mode-b').props.accessibilityState.selected).toBe(false)
  })

  it('types a decimal as a number', async () => {
    await opened([setting('ratio', { type: 'float', value: 0.5 })])

    expect(screen.getByTestId('setting-ratio').props.keyboardType).toBe('numeric')
  })

  it('names a typed setting by its label', async () => {
    await opened([setting('quota', { label: 'Quota' })])

    expect(screen.getByTestId('setting-quota').props.accessibilityLabel).toBe('Quota')
  })

  it('labels the actions of a typed setting', async () => {
    await opened([setting('cap', { type: 'int_or_null', value: null, null_label: 'No limit' })])

    await fireEvent.changeText(screen.getByTestId('setting-cap'), '3')
    expect(within(screen.getByTestId('setting-cap-save')).getByText('Save')).toBeTruthy()
    expect(within(screen.getByTestId('setting-cap-clear')).getByText('No limit')).toBeTruthy()
  })

  it('offers no clearing of a value that may not be None', async () => {
    await opened([setting('quota')])

    expect(screen.queryByTestId('setting-quota-clear')).toBeNull()
  })

  it('locks saving and clearing a typed setting while its change is being saved', async () => {
    await opened([setting('cap', { type: 'int_or_null', value: 3, null_label: 'No limit' })])
    mockChange.mockReturnValue(new Promise(() => {}))

    await fireEvent.changeText(screen.getByTestId('setting-cap'), '4')
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent.press(screen.getByTestId('setting-cap-save'))

    await waitFor(() => expect(screen.getByTestId('setting-cap-save').props.accessibilityState.disabled).toBe(true))
    expect(screen.getByTestId('setting-cap-clear').props.accessibilityState.disabled).toBe(true)
  })

  it('unlocks a setting once a change is answered, and clears the last error when changing again', async () => {
    await opened([setting('dark', { type: 'bool', value: false })])
    mockChange.mockResolvedValueOnce(refused(503, undefined))

    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    expect(screen.getByTestId('setting-dark').props.disabled).toBe(false)
    expect(screen.getByTestId('settings-error')).toBeTruthy()

    mockChange.mockReturnValue(new Promise(() => {}))
    // Not awaited: fireEvent's act() would wait on the never-resolving promise.
    fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    await waitFor(() => expect(screen.queryByTestId('settings-error')).toBeNull())
  })

  it('saves the next change against the version the last change returned', async () => {
    await opened([setting('dark', { type: 'bool', value: false })])
    mockChange.mockResolvedValue(saved(setting('dark', { type: 'bool', value: true })))

    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', true)
    await fireEvent(screen.getByTestId('setting-dark'), 'valueChange', false)

    expect(mockChange.mock.calls[1][2]).toEqual({ 'If-Match': '"v2"' })
  })

  it('names the features', async () => {
    await opened([])

    expect(screen.getByTestId('features-heading').props.children).toBe('Your features')
  })

  it('spaces each setting and lays its controls out in a wrapping row', async () => {
    await opened([
      setting('quota'),
      setting('mode', { type: 'str', value: 'a', choices: [{ value: 'a', label: 'A' }] }),
      setting('limit', { value: null, null_label: 'No limit' }),
    ])
    // A choice, a value left at None and a field: each lays out its controls alike.
    for (const name of ['mode', 'limit']) {
      expect(screen.getByTestId(`setting-${name}-choices`).props.style).toEqual(
        screen.getByTestId('setting-quota-choices').props.style
      )
    }

    expect(screen.getByTestId('setting-quota-row').props.style).toEqual({ gap: 4 })
    expect(screen.getByTestId('setting-quota-choices').props.style).toEqual({
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 8,
    })
  })
})
