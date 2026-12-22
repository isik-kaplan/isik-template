import { personalAccessTokensAreOn } from '@/lib/personalAccessTokens'

describe('personalAccessTokensAreOn', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED
  })

  it('follows the build setting, and the answer given at generation when unset', () => {
    expect(personalAccessTokensAreOn()).toBe({{ "true" if cookiecutter.personal_access_tokens == "on" else "false" }})
    process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED = 'true'
    expect(personalAccessTokensAreOn()).toBe(true)
    process.env.EXPO_PUBLIC_PERSONAL_ACCESS_TOKENS_ENABLED = 'false'
    expect(personalAccessTokensAreOn()).toBe(false)
  })
})
