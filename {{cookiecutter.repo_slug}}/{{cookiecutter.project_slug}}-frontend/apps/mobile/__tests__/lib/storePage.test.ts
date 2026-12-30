import { storePage } from '@/lib/storePage'

import release from '../../release.config.json'
import { Platform } from 'react-native'

describe('storePage', () => {
  it.each([
    ['android', '', 'https://play.google.com/store/apps/details?id={{ cookiecutter.app_id }}'],
    ['ios', '123456', 'https://apps.apple.com/app/id123456'],
    ['ios', '', null],
  ] as const)("is this app's page on %s with the App Store id %j", (os, id, page) => {
    jest.replaceProperty(Platform, 'OS', os)
    jest.replaceProperty(release.ios, 'appStoreId', id)

    expect(storePage()).toBe(page)
    jest.restoreAllMocks()
  })
})
