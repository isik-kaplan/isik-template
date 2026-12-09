import { getConfig, namespaces } from '@/i18n/config'

import i18next from 'i18next'
import { describe, expect, it } from 'vitest'

describe('getConfig', () => {
  it('defaults to English, with values left unescaped for React to escape itself', () => {
    const config = getConfig()

    expect(config.lng).toBe('en')
    expect(config.fallbackLng).toBe('en')
    expect(config.interpolation).toEqual({ escapeValue: false })
  })

  it('defaults to every namespace when none is given', () => {
    expect(getConfig().ns).toEqual(namespaces)
  })

  it('scopes to the given namespaces when some are given', () => {
    expect(getConfig(['auth']).ns).toEqual(['auth'])
  })

  it('uses the given language instead of the default', () => {
    expect(getConfig(undefined, 'en').lng).toBe('en')
  })

  it('shows English for a string left blank, and the key for one English has not got either', async () => {
    const i18n = i18next.createInstance()
    await i18n.init({
      ...getConfig(['auth']),
      lng: 'tr',
      resources: { en: { auth: { greeting: 'Hello' } }, tr: { auth: { greeting: '', farewell: '' } } },
    })

    expect(i18n.t('auth:greeting')).toBe('Hello')
    expect(i18n.t('auth:farewell')).toBe('farewell')
  })
})
