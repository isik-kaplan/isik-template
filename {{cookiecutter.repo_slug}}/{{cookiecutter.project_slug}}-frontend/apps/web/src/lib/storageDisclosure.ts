import type { Translate } from '@/i18n/config'
import disclosure from '@/legal/storage.json'
import type { Analytics } from '@/lib/analytics'

/** The disclosure's page, linked beside the legal documents. */
export const STORAGE_PAGE = '/docs/storage'

export function storageKindLabels(t: Translate) {
  return {
    cookie: t('legal:storageKindCookie'),
    localStorage: t('legal:storageKindLocalStorage'),
    sessionStorage: t('legal:storageKindSessionStorage'),
    serviceWorker: t('legal:storageKindServiceWorker'),
{%- if cookiecutter.offline != "excluded" %}
    indexedDB: t('legal:storageKindIndexedDB'),
    cacheStorage: t('legal:storageKindCacheStorage'),
{%- endif %}
  }
}

export function storagePurposeLabels(t: Translate) {
  return {
    session: t('legal:storagePurposeSession'),
    csrf: t('legal:storagePurposeCsrf'),
{%- if cookiecutter.impersonation != "excluded" %}
    impersonation: t('legal:storagePurposeImpersonation'),
{%- endif %}
    sidebar: t('legal:storagePurposeSidebar'),
    timeZone: t('legal:storagePurposeTimeZone'),
    theme: t('legal:storagePurposeTheme'),
    paintings: t('legal:storagePurposePaintings'),
    pendingAct: t('legal:storagePurposePendingAct'),
    tooYoung: t('legal:storagePurposeTooYoung'),
    push: t('legal:storagePurposePush'),
{%- if cookiecutter.offline != "excluded" %}
    offlineCopy: t('legal:storagePurposeOfflineCopy'),
    offlineSignedOut: t('legal:storagePurposeOfflineSignedOut'),
    offlineData: t('legal:storagePurposeOfflineData'),
    offlinePage: t('legal:storagePurposeOfflinePage'),
{%- endif %}
    storageOff: t('legal:storagePurposeStorageOff'),
    analyticsChoice: t('legal:storagePurposeAnalyticsChoice'),
    gaVisitor: t('legal:storagePurposeGaVisitor'),
    gaVisit: t('legal:storagePurposeGaVisit'),
  }
}

export function storageSetByLabels(t: Translate) {
  return { site: t('legal:storageSetBySite'), google: t('legal:storageSetByGoogle') }
}

export function storageLastsLabels(t: Translate) {
  return {
    session: t('legal:storageLastsSession'),
    year: t('legal:storageLastsYear'),
{%- if cookiecutter.impersonation != "excluded" %}
    browser: t('legal:storageLastsBrowser'),
{%- endif %}
    week: t('legal:storageLastsWeek'),
    day: t('legal:storageLastsDay'),
    tab: t('legal:storageLastsTab'),
    cleared: t('legal:storageLastsCleared'),
{%- if cookiecutter.offline != "excluded" %}
    offline: t('legal:storageLastsOffline'),
{%- endif %}
    askedAgain: t('legal:storageLastsAskedAgain'),
    sixMonths: t('legal:storageLastsSixMonths'),
  }
}

export function storageGroupLabels(t: Translate) {
  return {
    needed: t('legal:storageGroupNeeded'),
    preferences: t('legal:storageGroupPreferences'),
    counting: t('legal:storageGroupCounting'),
  }
}

export function storageGroupHints(t: Translate) {
  return {
    needed: t('legal:storageGroupNeededHint'),
    preferences: t('legal:storageGroupPreferencesHint'),
    counting: t('legal:storageGroupCountingHint'),
  }
}

export type StorageItem = {
  name: string
  kind: keyof ReturnType<typeof storageKindLabels>
  purpose: keyof ReturnType<typeof storagePurposeLabels>
  setBy: keyof ReturnType<typeof storageSetByLabels>
  lasts: keyof ReturnType<typeof storageLastsLabels>
  /** How a visitor turns it off on the page; without, the site needs it. What `keep` names is asked of mayKeep()
   *  before each write. */
  choice?: 'keep' | 'analytics' | 'push'{% if cookiecutter.offline != "excluded" %} | 'offline'{% endif %}
  /** What has to be on for it to be set at all; always listed without. */
  onlyWith?: 'google' | 'minimumAge'{% if cookiecutter.offline != "excluded" %} | 'offline'{% endif %}{% if cookiecutter.impersonation != "excluded" %} | 'impersonation'{% endif %}
}

/** Every cookie and storage key the site can set; the e2e suite fails on one the page leaves out. */
export const STORAGE_ITEMS = disclosure.items as readonly StorageItem[]

/** What is on, as the server reads it: the page discloses that and no more. */
{% if cookiecutter.offline != "excluded" and cookiecutter.impersonation != "excluded" -%}
export type Disclosed = {
  analytics: Analytics | null
  sentry: boolean
  minimumAge?: boolean
  offline?: boolean
  impersonation: boolean
}
{% else -%}
export type Disclosed = { analytics: Analytics | null; sentry: boolean; minimumAge?: boolean{% if cookiecutter.offline != "excluded" %}; offline?: boolean{% endif %}{% if cookiecutter.impersonation != "excluded" %}; impersonation: boolean{% endif %} }
{% endif -%}

export function storageItems({% if cookiecutter.impersonation != "excluded" %}{
  analytics,
  minimumAge = false,
{%- if cookiecutter.offline != "excluded" %}
  offline = false,
{%- endif %}
  impersonation,
}{% else %}{ analytics, minimumAge = false{% if cookiecutter.offline != "excluded" %}, offline = false{% endif %} }{% endif %}: Omit<Disclosed, 'sentry'>): StorageItem[] {
  const google = analytics?.tool === 'google' ? analytics.site : ''
{%- if cookiecutter.impersonation != "excluded" %}
  const on = { google: google !== '', minimumAge{% if cookiecutter.offline != "excluded" %}, offline{% endif %}, impersonation }
{%- else %}
  const on = { google: google !== '', minimumAge{% if cookiecutter.offline != "excluded" %}, offline{% endif %} }
{%- endif %}
  return STORAGE_ITEMS.filter(({ onlyWith }) => !onlyWith || on[onlyWith]).map((item) => ({
    ...item,
    // Google names it after the measurement ID, less its G-.
    name: item.name.replace('<id>', google.replace('G-', '')),
  }))
}

/** The other companies' services a visit reaches, each with what it is sent. */
export function storageServices(t: Translate, { analytics, sentry }: Pick<Disclosed, 'analytics' | 'sentry'>) {
  const tools = {
    plausible: { name: 'Plausible', sent: t('legal:serviceSentPlausible') },
    umami: { name: 'Umami', sent: t('legal:serviceSentUmami') },
    google: { name: 'Google Analytics', sent: t('legal:serviceSentGoogle') },
  }
  return [
    ...(sentry ? [{ name: 'Sentry', sent: t('legal:serviceSentSentry') }] : []),
    ...(analytics ? [tools[analytics.tool]] : []),
  ]
}
