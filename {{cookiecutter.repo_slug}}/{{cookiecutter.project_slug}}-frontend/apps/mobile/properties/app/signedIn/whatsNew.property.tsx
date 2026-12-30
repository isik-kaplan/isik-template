import WhatsNew from '@/app/(authenticated)/profile/whats-new'

import app from '../../../package.json'
import release from '../../../release.config.json'
import { json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { Linking, Platform } from 'react-native'

const NEWER = '99.0.0'
const OLDER = '0.0.1'

describe("what's new", () => {
  it('marks the release this phone runs, and offers a newer one from the store it knows', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await fc.assert(
      fc.asyncProperty(
        fc.subarray([NEWER, app.version, OLDER], { minLength: 1 }),
        fc.constantFrom('ios', 'android'),
        fc.constantFrom('', '123456'),
        async (versions, os, id) => {
          openURL.mockClear()
          const platform = jest.replaceProperty(Platform, 'OS', os as typeof Platform.OS)
          const known = jest.replaceProperty(release.ios, 'appStoreId', id)
          serve(() =>
            json(
              200,
              versions.map((version) => ({ version, date: '2026-12-21', notes: [`In ${version}`] }))
            )
          )
          const view = await render(<WhatsNew />)
          await waitFor(() => expect(screen.getByText(`In ${versions[0]}`)).toBeTruthy())

          const filled = versions.filter(
            (version) => screen.getByTestId(`release-${version}-mark`).props.style.backgroundColor
          )
          expect(filled).toEqual(versions.filter((version) => version === app.version))
          expect(Boolean(screen.queryByText('On this phone'))).toBe(versions.includes(app.version))
          expect(Boolean(screen.queryByTestId('whats-new-update'))).toBe(versions.includes(NEWER))
          const button = screen.queryByTestId('whats-new-update-open')
          expect(Boolean(button)).toBe(versions.includes(NEWER) && (os === 'android' || id !== ''))
          if (button) {
            await fireEvent.press(button)
            expect(openURL.mock.calls[0][0]).toContain(os === 'android' ? 'play.google.com' : `/id${id}`)
          }
          await view.unmount()
          platform.restore()
          known.restore()
        }
      ),
      {
        examples: [
          [[NEWER, app.version], 'ios', ''],
          [[NEWER, app.version], 'ios', '123456'],
          [[NEWER, OLDER], 'android', ''],
        ],
      }
    )
  })
})
