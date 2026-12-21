import WhatsNew from '@/app/(authenticated)/profile/whats-new'
import i18n from '@/lib/i18n'

import app from '../../../../package.json'
import { act, render, screen, waitFor } from '@testing-library/react-native'

const mockChangelog = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ releaseNotes: (language: string) => mockChangelog(language) }) }))

const release = (version: string, date = '2026-12-21') => ({
  version,
  date,
  notes: ['A new screen.', 'A bug fixed.'],
})
const texts = () => screen.getAllByText(/./).map((node) => [node.props.children].flat().join(''))

describe('WhatsNew', () => {
  beforeEach(() => jest.clearAllMocks())

  it('waits for the releases with a spinner', async () => {
    mockChangelog.mockReturnValue(new Promise(() => undefined))
    await render(<WhatsNew />)
    expect(screen.getByTestId('whats-new-loading')).toBeTruthy()
  })

  it("lists each release, its day and notes in the phone's language, marking the one this phone runs", async () => {
    mockChangelog.mockResolvedValue({ data: [release(app.version), release('0.0.1', '2026-01-02')] })
    await render(<WhatsNew />)
    await waitFor(() => expect(screen.getByTestId(`release-${app.version}`)).toBeTruthy())

    expect(texts()).toEqual([
      'Back',
      "What's new",
      `Version ${app.version}`,
      'December 21, 2026 · On this phone',
      '·  A new screen.',
      '·  A bug fixed.',
      'Version 0.0.1',
      'January 2, 2026',
      '·  A new screen.',
      '·  A bug fixed.',
    ])
    expect(mockChangelog).toHaveBeenCalledWith('en')
    expect(screen.queryByTestId('whats-new-update')).toBeNull()
  })

  it('reads the notes again in a language the phone switches to', async () => {
    mockChangelog.mockResolvedValue({ data: [release(app.version)] })
    await render(<WhatsNew />)
    await waitFor(() => expect(mockChangelog).toHaveBeenCalledWith('en'))

    await act(() => i18n.changeLanguage('de'))

    await waitFor(() => expect(mockChangelog).toHaveBeenLastCalledWith('de'))
    await act(() => i18n.changeLanguage('en'))
  })

  it('says when a newer release is out than this phone runs', async () => {
    mockChangelog.mockResolvedValue({ data: [release('99.0.0'), release(app.version)] })
    await render(<WhatsNew />)

    await waitFor(() =>
      expect(screen.getByTestId('whats-new-update').props.children).toBe(
        `Version 99.0.0 is out; this phone has ${app.version}. Update from your app store.`
      )
    )
  })

  it('says when there is nothing yet, or the list could not be read', async () => {
    mockChangelog.mockResolvedValue({ data: [] })
    const { unmount } = await render(<WhatsNew />)
    await waitFor(() => expect(screen.getByText('Nothing to show yet.')).toBeTruthy())
    unmount()

    mockChangelog.mockResolvedValue({ data: undefined })
    await render(<WhatsNew />)
    await waitFor(() => expect(screen.getByText("What's new couldn't be loaded. Try again in a moment.")).toBeTruthy())
  })
})
