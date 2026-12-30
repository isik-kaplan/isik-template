import release from '../release.config.json'
import { Platform } from 'react-native'

/** The app's own page in the phone's store, or null for an iPhone until release.config.json has its App Store id. */
export function storePage(): string | null {
  if (Platform.OS === 'android') return 'https://play.google.com/store/apps/details?id={{ cookiecutter.app_id }}'
  const id = release.ios.appStoreId
  return id ? `https://apps.apple.com/app/id${id}` : null
}
