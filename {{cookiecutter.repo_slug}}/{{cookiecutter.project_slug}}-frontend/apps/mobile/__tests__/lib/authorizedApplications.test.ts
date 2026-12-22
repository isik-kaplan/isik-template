import { applicationsAreOn } from '@/lib/authorizedApplications'

describe('applicationsAreOn', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_OAUTH_PROVIDER_MODE
  })

  it('is on in every mode but off, and follows the answer given at generation when unset', () => {
    expect(applicationsAreOn()).toBe({{ "false" if cookiecutter.oauth_provider == "off" else "true" }})
    for (const [mode, on] of [
      ['off', false],
      ['approval', true],
      ['auto', true],
    ] as const) {
      process.env.EXPO_PUBLIC_OAUTH_PROVIDER_MODE = mode
      expect(applicationsAreOn()).toBe(on)
    }
  })
})
