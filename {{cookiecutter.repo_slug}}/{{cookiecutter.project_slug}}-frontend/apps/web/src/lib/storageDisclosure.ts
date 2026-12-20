import type { Translate } from '@/i18n/config'
import disclosure from '@/legal/storage.json'

/** The disclosure's page, a tab beside the legal documents. */
export const STORAGE_PAGE = '/docs/storage'

export function storageKindLabels(t: Translate) {
  return {
    cookie: t('legal:storageKindCookie'),
    localStorage: t('legal:storageKindLocalStorage'),
  }
}

export function storagePurposeLabels(t: Translate) {
  return {
    session: t('legal:storagePurposeSession'),
    csrf: t('legal:storagePurposeCsrf'),
    theme: t('legal:storagePurposeTheme'),
  }
}

export type StorageItem = {
  name: string
  kind: keyof ReturnType<typeof storageKindLabels>
  purpose: keyof ReturnType<typeof storagePurposeLabels>
}

/** Every cookie and storage key the site sets; the e2e suite fails on one missing here. */
export const STORAGE_ITEMS = disclosure.items as readonly StorageItem[]
