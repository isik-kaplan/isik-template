import type { TFunction } from 'i18next'

// Written out: an assembled key is a plain string to the type checker.
export function historyFieldLabels(t: TFunction): Record<string, string> {
  return {
    username: t('profileDetailsUsernameLabel'),
    email: t('profileDetailsEmailLabel'),
    first_name: t('profileDetailsFirstNameLabel'),
    last_name: t('profileDetailsLastNameLabel'),
    language: t('profileDetailsLanguageLabel'),
    password: t('profileHistoryFieldPassword'),
    last_login: t('profileHistoryFieldLastLogin'),
    is_active: t('profileHistoryFieldActive'),
    is_staff: t('profileHistoryFieldStaff'),
    is_superuser: t('profileHistoryFieldSuperuser'),
  }
}

export function historyActionLabels(t: TFunction): Record<string, string> {
  return {
    insert: t('profileHistoryActionInsert'),
    update: t('profileHistoryActionUpdate'),
    delete: t('profileHistoryActionDelete'),
  }
}

// Bookkeeping every save touches, which says nothing about what the person changed.
const UNTOLD = new Set(['updated_at'])

/** The fields one event changed; an unlabelled field keeps its own name rather than disappearing. */
export function changedFields(changes: Record<string, unknown> | null, labels: Record<string, string>): string[] {
  return (
    Object.keys(changes ?? {})
      .filter((field) => !UNTOLD.has(field))
      // An own-property check, not `??`: a field named like an Object.prototype member is still a field.
      .map((field) => (Object.hasOwn(labels, field) ? labels[field] : field))
  )
}
