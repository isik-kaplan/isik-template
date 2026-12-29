import { AgreementGate } from '@/components'

import i18n from '@/lib/i18n'
import { ASK_AGAIN_AFTER_MS, type DocumentToAgree } from '@/lib/useAgreements'
import { look, themeOf } from '@/theme'

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { AccessibilityInfo, Linking, type StyleProp, StyleSheet, Text, type ViewStyle } from 'react-native'

const mockAsk = jest.fn()
const mockAgree = jest.fn()
jest.mock('@/lib/api', () => ({
  getApi: () => ({
    documentsToAgree: (...args: unknown[]) => mockAsk(...args),
    agreeToDocuments: (...args: unknown[]) => mockAgree(...args),
  }),
}))
const mockSteps: string[] = []
jest.mock('@/lib/ageGate', () => ({ leaveThisPhone: async () => void mockSteps.push('signed out') }))
let mockSelfDeletion = false
jest.mock('@/lib/serverSwitches', () => ({ useServerSwitches: () => ({ selfDeletion: mockSelfDeletion }) }))
{%- if cookiecutter.data_export != "excluded" %}
let mockExport = false
jest.mock('@/lib/useDataExport', () => ({ useDataExportOffered: () => mockExport }))
{%- endif %}
let mockOn = true
jest.mock('@/lib/legalDocuments', () => ({ legalDocumentsAreOn: () => mockOn }))
let mockPath = '/home'
const mockPush = jest.fn()
jest.mock('expo-router', () => ({
  usePathname: () => mockPath,
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (href: string) => void mockSteps.push(href),
  },
}))

const answered = (status: number, data?: unknown) => ({ data, response: new Response(null, { status }) })
const TERMS: DocumentToAgree = {
  text: 'text-1',
  document: 'terms-of-service',
  title: 'Terms of Service',
  label: '3',
  language: 'en',
  effective_at: null,
  changes: [
    { label: '3', note: 'Shorter words.\nSame rules.' },
    { label: '2', note: 'Refunds.' },
  ],
  page: 'http://example.test/docs/legal/terms-of-service/v3',
}
const PRIVACY: DocumentToAgree = {
  ...TERMS,
  text: 'text-2',
  document: 'privacy-policy',
  title: 'Privacy Policy',
  changes: [],
  page: 'http://example.test/docs/legal/privacy-policy/v1',
}

const gate = () => (
  <AgreementGate>
    <Text>the app</Text>
  </AgreementGate>
)
const theApp = () => screen.getByTestId('signed-in-app', { includeHiddenElements: true })
const isShown = () => screen.queryByText('the app') !== null
const press = (testID: string) => fireEvent.press(screen.getByTestId(testID))
const box = (document: string) => screen.getByTestId(`agreement-tick-${document}`)
const isTicked = (document: string) => box(document).props.accessibilityState.checked
async function tickAll() {
  for (const each of screen.getAllByRole('checkbox'))
    if (!each.props.accessibilityState.checked) await fireEvent.press(each)
}
async function agreeToAll() {
  await tickAll()
  await press('agreement-agree')
}
const isOff = () => screen.getByTestId('agreement-agree').props.accessibilityState.disabled

async function opened(owed: DocumentToAgree[] = [TERMS, PRIVACY]) {
  mockAsk.mockResolvedValueOnce(answered(200, owed))
  const view = await render(gate())
  await screen.findByTestId('agreement')
  return view
}

let focused: jest.SpyInstance
beforeEach(() => {
  for (const mock of [mockAsk, mockAgree, mockPush]) mock.mockReset()
  focused = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => undefined)
  focused.mockClear()
  mockSteps.length = 0
  mockSelfDeletion = false
{%- if cookiecutter.data_export != "excluded" %}
  mockExport = false
{%- endif %}
  mockOn = true
  mockPath = '/home'
})
afterEach(() => jest.restoreAllMocks())

describe('AgreementGate', () => {
  it('asks for every document together, in place of the app', async () => {
    await opened()

    expect(mockAsk.mock.calls).toEqual([['en']])
    expect(isShown()).toBe(false)
    expect(theApp().props.style).toEqual({ display: 'none' })
    expect(screen.getByTestId('agreement-heading').props.children).toBe('Before you go on')
    expect(screen.getByTestId('agreement-body').props.children).toBe("Please read what's below and agree to it.")
    expect(screen.getByTestId('agreement-title-terms-of-service').props.children).toBe(
      'I agree to the Terms of Service'
    )
    expect(screen.getByTestId('agreement-changes-terms-of-service').props.children).toBe('What changed')
    expect(screen.getByText('Version 3')).toBeTruthy()
    expect(screen.getByText('Version 2')).toBeTruthy()
    expect(screen.getByTestId('agreement-note-terms-of-service-3').props.children).toBe('Shorter words.\nSame rules.')
    expect(screen.getByTestId('agreement-note-terms-of-service-2').props.children).toBe('Refunds.')
    expect(screen.getByTestId('agreement-title-privacy-policy').props.children).toBe('I agree to the Privacy Policy')
    expect(screen.queryByTestId('agreement-changes-privacy-policy')).toBeNull()
    expect(screen.getByTestId('agreement-agree-label').props.children).toBe('Continue')
    expect(screen.getByText("If you'd rather not agree, you can still:")).toBeTruthy()
    expect(screen.queryByTestId('agreement-error')).toBeNull()
  })

  it('goes on only once every document is ticked, none of them beforehand', async () => {
    await opened()
    const standing = () => [isTicked('terms-of-service'), isTicked('privacy-policy'), isOff()]
    expect(standing()).toEqual([false, false, true])
    expect(screen.queryAllByTestId(/^agreement-mark-/)).toHaveLength(0)

    await fireEvent.press(box('privacy-policy'))
    expect(standing()).toEqual([false, true, true])
    expect(screen.queryAllByTestId(/^agreement-mark-/)).toHaveLength(1)
    await fireEvent.press(box('terms-of-service'))
    expect(standing()).toEqual([true, true, false])
    await fireEvent.press(box('privacy-policy'))
    expect(standing()).toEqual([true, false, true])
  })

  it('draws a box for each document, with a square inside once it is ticked', async () => {
    await opened()
    const { colors } = themeOf('light')
    const styleOf = (node: { props: { style?: StyleProp<ViewStyle> } } | null) => StyleSheet.flatten(node?.props.style)
    const document = screen.getByTestId('agreement-terms-of-service')
    expect(styleOf(document)).toEqual({ gap: 8, borderWidth: 1, borderColor: colors.border, padding: 12 })
    expect(styleOf(screen.getByTestId('agreement-heading').parent)).toEqual({ alignItems: 'center', gap: 8 })
    expect(styleOf(screen.getByTestId('agreement-title-terms-of-service').parent)).toEqual({ flex: 1 })
    expect(styleOf(screen.getByTestId('agreement-sign-out').parent)).toEqual({
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      columnGap: 24,
      rowGap: 12,
    })
    expect(styleOf(box('terms-of-service'))).toEqual({ flexDirection: 'row', gap: 12 })

    const square = {
      width: 24,
      height: 24,
      borderWidth: 2,
      borderColor: colors.muted,
      alignItems: 'center',
      justifyContent: 'center',
    }
    const drawn = () => styleOf(screen.getByTestId('agreement-box-terms-of-service'))
    expect(drawn()).toEqual(square)
    await fireEvent.press(box('terms-of-service'))
    expect(drawn()).toEqual({ ...square, borderColor: colors.primary })
    expect(styleOf(screen.getByTestId('agreement-mark-terms-of-service'))).toEqual({
      width: 12,
      height: 12,
      backgroundColor: colors.primary,
    })
  })

  it('starts a screen reader at its heading, once', async () => {
    await opened()

    expect(focused).toHaveBeenCalledTimes(1)
    expect(focused).toHaveBeenCalledWith(expect.anything(), 'focus')
  })

  it("opens each version's page as the app's other legal links do", async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await opened()

    expect(screen.getAllByText('Read it').map((each) => each.props.style)).toEqual([look.link(), look.link()])
    expect(screen.getByTestId('agreement-read-terms-of-service').props.accessibilityLabel).toBe(
      'Read it: Terms of Service'
    )
    expect(screen.getByTestId('agreement-read-terms-of-service').props.accessibilityRole).toBe('link')
    await press('agreement-read-terms-of-service')
    await press('agreement-read-privacy-policy')

    expect(openURL.mock.calls).toEqual([[TERMS.page], [PRIVACY.page]])
  })

  it('shows the app while nothing is known, and after when nothing is owed', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockAsk.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await render(gate())
    expect(isShown()).toBe(true)

    await act(async () => answer(answered(200, [])))
    expect(isShown()).toBe(true)
    expect(theApp().props.style).toEqual({ flex: 1 })
    expect(screen.queryByTestId('agreement')).toBeNull()
  })

  it('asks nothing while there are no legal documents', async () => {
    mockOn = false
    await render(gate())

    expect(mockAsk).not.toHaveBeenCalled()
    expect(isShown()).toBe(true)
  })

  it.each([
    ['the server cannot be reached', () => Promise.resolve(answered(503))],
    ['the keychain is locked', () => Promise.reject(new Error('locked'))],
  ])('lets them go on when %s, and asks again on the next screen', async (_, answer) => {
    mockAsk.mockImplementationOnce(answer)
    const { rerender } = await render(gate())
    expect(isShown()).toBe(true)

    mockAsk.mockResolvedValue(answered(200, [TERMS]))
    mockPath = '/notifications'
    await rerender(gate())

    await waitFor(() => expect(isShown()).toBe(false))
    expect(mockAsk).toHaveBeenCalledTimes(2)
  })

  it('asks again on a screen opened five minutes later, and on none before', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    mockAsk.mockResolvedValue(answered(200, []))
    const { rerender } = await render(gate())

    now.mockReturnValue(1_800_000_000_000 + ASK_AGAIN_AFTER_MS - 1)
    mockPath = '/profile'
    await rerender(gate())
    expect(mockAsk).toHaveBeenCalledTimes(1)

    now.mockReturnValue(1_800_000_000_000 + ASK_AGAIN_AFTER_MS)
    mockPath = '/notifications'
    await rerender(gate())
    expect(mockAsk).toHaveBeenCalledTimes(2)
    expect(ASK_AGAIN_AFTER_MS).toBe(300_000)
  })

  it.each(['/profile/delete', {% if cookiecutter.data_export != "excluded" %}'/profile/data-export', {% endif %}'/prove'])(
    'opens %s without agreeing, and asks again on the way out of it',
    async (path) => {
      const { rerender } = await opened()

      mockPath = path
      await rerender(gate())
      expect(isShown()).toBe(true)
      expect(screen.queryByTestId('agreement')).toBeNull()

      mockPath = '/home'
      await rerender(gate())
      expect(isShown()).toBe(false)
      expect(mockAsk).toHaveBeenCalledTimes(1)
    }
  )

  it('asks nothing on a screen that opens without agreeing', async () => {
    mockPath = '/prove'
    await render(gate())

    expect(mockAsk).not.toHaveBeenCalled()
  })

  it('agrees to all of them at once and opens the app again', async () => {
    await opened()
    let answer: (value: unknown) => void = () => undefined
    mockAgree.mockReturnValue(new Promise((resolve) => (answer = resolve)))

    await tickAll()
    void press('agreement-agree')
    await waitFor(() => expect(isOff()).toBe(true))
    expect(mockAgree.mock.calls).toEqual([[['text-1', 'text-2'], expect.stringMatching(/^[0-9a-f-]{36}$/), 'en']])
    answer(answered(200, []))

    await waitFor(() => expect(isShown()).toBe(true))
    expect(mockAsk).toHaveBeenCalledTimes(1)
  })

  it('asks about a later version without an error left over, in a language switched to meanwhile', async () => {
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
    const { rerender } = await opened()
    mockAgree.mockResolvedValue(answered(200, []))
    await agreeToAll()
    await waitFor(() => expect(isShown()).toBe(true))

    await act(() => i18n.changeLanguage('de'))
    now.mockReturnValue(1_800_000_000_000 + ASK_AGAIN_AFTER_MS)
    mockAsk.mockResolvedValue(answered(200, [{ ...TERMS, text: 'text-9' }]))
    mockPath = '/profile'
    await rerender(gate())

    await screen.findByTestId('agreement')
    expect(mockAsk).toHaveBeenLastCalledWith('de')
    expect(screen.queryByTestId('agreement-error')).toBeNull()
    await act(() => i18n.changeLanguage('en'))
  })

  it('shows what is still owed when another version came into force meanwhile', async () => {
    await opened()
    mockAgree.mockResolvedValue(answered(200, [PRIVACY]))

    await agreeToAll()

    expect(screen.getByTestId('agreement-error').props.children).toBe(
      'A document changed meanwhile. Check it again before you agree.'
    )
    expect(screen.queryByTestId('agreement-terms-of-service')).toBeNull()
  })

  it('fetches the list again when a document changed, and agrees to what it then shows', async () => {
    await opened()
    mockAgree.mockResolvedValueOnce(answered(409))
    mockAsk.mockResolvedValueOnce(answered(200, [{ ...TERMS, text: 'text-9' }]))
    await agreeToAll()
    expect(screen.getByTestId('agreement-error').props.children).toBe(
      'A document changed meanwhile. Check it again before you agree.'
    )

    mockAgree.mockResolvedValueOnce(answered(200, []))
    await agreeToAll()
    expect(mockAgree.mock.lastCall?.[0]).toEqual(['text-9'])
    expect(isShown()).toBe(true)
  })

  it.each([
    ['it was saved already', 409, answered(200, [])],
    ['the documents were switched off', 404, answered(404)],
    ['a document changed and the list cannot be read', 409, answered(503)],
  ])('goes on when %s', async (_, status, list) => {
    await opened()
    mockAgree.mockResolvedValue(answered(status))
    mockAsk.mockResolvedValueOnce(list)

    await agreeToAll()

    expect(isShown()).toBe(true)
  })

  it.each([
    ['the server fails', () => Promise.resolve(answered(503))],
    ['the keychain is locked', () => Promise.reject(new Error('locked'))],
  ])('says so when %s, keeps the question, and forgets the error on the next try', async (_, answer) => {
    await opened()
    mockAgree.mockImplementationOnce(answer)
    await agreeToAll()
    expect(screen.getByTestId('agreement-error').props.children).toBe("We couldn't save that. Try again.")
    expect(screen.getByTestId('agreement-terms-of-service')).toBeTruthy()
    expect(mockAsk).toHaveBeenCalledTimes(1)
    expect(isOff()).toBe(false)

    let fail: (value: unknown) => void = () => undefined
    mockAgree.mockReturnValue(new Promise((resolve) => (fail = resolve)))
    await tickAll()
    void press('agreement-agree')
    await waitFor(() => expect(screen.queryByTestId('agreement-error')).toBeNull())
    fail(answered(503))
    await waitFor(() => expect(screen.getByTestId('agreement-error')).toBeTruthy())
  })

  it('may be left by signing out', async () => {
    await opened()
    expect(screen.getByText('Log out')).toBeTruthy()

    await press('agreement-sign-out')

    await waitFor(() => expect(mockSteps).toEqual(['signed out', '/login']))
  })

  it('offers what else there is, and leads there', async () => {
    await opened()
{%- if cookiecutter.data_export != "excluded" %}
    expect(screen.queryByTestId('agreement-export')).toBeNull()
{%- endif %}
    expect(screen.queryByTestId('agreement-delete')).toBeNull()

    mockSelfDeletion = true
{%- if cookiecutter.data_export != "excluded" %}
    mockExport = true
{%- endif %}
    await opened([PRIVACY])
{%- if cookiecutter.data_export != "excluded" %}
    expect(screen.getByText('Download your data')).toBeTruthy()
    await press('agreement-export')
{%- endif %}
    expect(screen.getByText('Delete your account')).toBeTruthy()
    await press('agreement-delete')
    expect(mockPush.mock.calls).toEqual([{% if cookiecutter.data_export != "excluded" %}['/profile/data-export'], {% endif %}['/profile/delete']])
  })
})
