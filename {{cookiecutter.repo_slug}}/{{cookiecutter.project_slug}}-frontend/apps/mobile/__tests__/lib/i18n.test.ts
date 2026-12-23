function loadWithLocales(locales: { languageCode: string | null }[]) {
  jest.resetModules()
  jest.doMock('expo-localization', () => ({ getLocales: () => locales }))
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/lib/i18n')
}

describe('i18n', () => {
  afterEach(() => {
    jest.dontMock('expo-localization')
  })

  it('initializes synchronously with English resources ready to use', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'en' }])
    expect(i18n.language).toBe('en')
    expect(i18n.t('loginHeading')).toBe('Log in')
  })

  it('interpolates params into a resource string', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'en' }])
    expect(i18n.t('homeHeadingWithEmail', { email: 'jane@test.test' })).toBe("You're logged in as jane@test.test")
  })

  it('shows English for a string another language left blank, as a bake scaffolds them', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'en' }])
    i18n.addResourceBundle('xx', 'translation', { loginHeading: '' })
    expect(i18n.t('loginHeading', { lng: 'xx' })).toBe('Log in')
  })

  it('falls back to the key itself for an unknown key', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'en' }])
    expect(i18n.t('thisKeyDoesNotExist')).toBe('thisKeyDoesNotExist')
  })

  it('does not HTML-escape interpolated values (React already escapes on render)', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'en' }])
    expect(i18n.t('homeHeadingWithEmail', { email: 'a&b' })).toBe("You're logged in as a&b")
  })

  it('falls back to English when the device locale is not one this app ships', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'de' }])
    expect(i18n.language).toBe('en')
  })

  it('falls back to English when the device reports no usable locale at all', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: null }])
    expect(i18n.language).toBe('en')
  })

  it('falls back to English when the device reports no locales at all', () => {
    const { default: i18n } = loadWithLocales([])
    expect(i18n.language).toBe('en')
  })

  it('picks the first supported locale among several', () => {
    const { default: i18n } = loadWithLocales([{ languageCode: 'de' }, { languageCode: 'en' }])
    expect(i18n.language).toBe('en')
  })

  it('resolves the device locale to a real second language, not just always en', () => {
    // Only meaningful once more than one language ships.
    const { SUPPORTED_LANGUAGES } = loadWithLocales([{ languageCode: 'en' }])
    const other = SUPPORTED_LANGUAGES.find((code: string) => code !== 'en')
    if (!other) return

    const { default: i18n } = loadWithLocales([{ languageCode: other }])

    expect(i18n.language).toBe(other)
  })

  it("loads that language's own resource bundle rather than silently falling back to English", () => {
    const { SUPPORTED_LANGUAGES } = loadWithLocales([{ languageCode: 'en' }])
    const other = SUPPORTED_LANGUAGES.find((code: string) => code !== 'en')
    if (!other) return

    const { default: i18n } = loadWithLocales([{ languageCode: other }])

    // Its own catalog, every key of it, blank until translated: what shows for a blank one is English.
    expect(i18n.language).toBe(other)
    expect(i18n.getResource(other, 'translation', 'loginHeading')).toBeDefined()
  })

  describe('setLanguage', () => {
    it('does nothing when the language is already the current one', async () => {
      const { default: i18n, setLanguage } = loadWithLocales([{ languageCode: 'en' }])
      const changeLanguageSpy = jest.spyOn(i18n, 'changeLanguage')

      setLanguage('en')
      await new Promise((resolve) => setTimeout(resolve, 0))

      // i18n.language alone can't tell: changeLanguage('en') would leave it "en" too.
      expect(changeLanguageSpy).not.toHaveBeenCalled()
      expect(i18n.language).toBe('en')
    })

    it('switches to a different supported language, when this app ships more than one', async () => {
      // Only meaningful once more than one language ships.
      const { default: i18n, setLanguage, SUPPORTED_LANGUAGES } = loadWithLocales([{ languageCode: 'de' }])
      const other = SUPPORTED_LANGUAGES.find((code: string) => code !== i18n.language)
      if (!other) return
      setLanguage(other)
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(i18n.language).toBe(other)
    })

    it('ignores a language this app does not ship', async () => {
      const { default: i18n, setLanguage } = loadWithLocales([{ languageCode: 'en' }])
      setLanguage('de')
      await new Promise((resolve) => setTimeout(resolve, 0))
      expect(i18n.language).toBe('en')
    })
  })

  describe('offerLanguages', () => {
    it('narrows what is shown and chosen to the shipped languages offered', () => {
      const { offerLanguages, offeredLanguages, setLanguage, default: i18n } = loadWithLocales([{ languageCode: 'en' }])

      offerLanguages(['en', 'xx'])
      setLanguage('tr')

      expect([offeredLanguages(), i18n.language]).toEqual([['en'], 'en'])
    })

    it('offers every shipped language when none offered ships', () => {
      const { offerLanguages, offeredLanguages, SUPPORTED_LANGUAGES } = loadWithLocales([{ languageCode: 'en' }])

      offerLanguages(['xx'])

      expect(offeredLanguages()).toEqual(SUPPORTED_LANGUAGES)
    })

    it("moves off a language no longer offered, to the device's", async () => {
      const { SUPPORTED_LANGUAGES } = loadWithLocales([{ languageCode: 'en' }])
      const other = SUPPORTED_LANGUAGES.find((code: string) => code !== 'en')
      if (!other) return
      const { offerLanguages, default: i18n } = loadWithLocales([{ languageCode: other }, { languageCode: 'en' }])

      offerLanguages(['en'])
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(i18n.language).toBe('en')
    })

    // From one it does not speak, so a project with English alone tries both too.
    it.each([
      ['chosen', ({ setLanguage }: typeof import('@/lib/i18n')) => setLanguage('en')],
      ['offered', ({ offerLanguages }: typeof import('@/lib/i18n')) => offerLanguages(['en'])],
    ])('comes back to a language it speaks once one is %s', async (_, act) => {
      const loaded = loadWithLocales([{ languageCode: 'en' }])
      await loaded.default.changeLanguage('xx')

      act(loaded)
      await new Promise((resolve) => setTimeout(resolve, 0))

      expect(loaded.default.language).toBe('en')
    })

    it('stays on a language still offered', () => {
      const { offerLanguages, default: i18n } = loadWithLocales([{ languageCode: 'en' }])
      const changeLanguageSpy = jest.spyOn(i18n, 'changeLanguage')

      offerLanguages(['en'])

      expect(changeLanguageSpy).not.toHaveBeenCalled()
    })
  })
})
