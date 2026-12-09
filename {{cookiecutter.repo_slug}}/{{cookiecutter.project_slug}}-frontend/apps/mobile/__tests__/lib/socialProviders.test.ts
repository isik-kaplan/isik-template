import { appleSignInEnabled, googleSignInEnabled, passwordsSignIn, socialLoginIsOn } from '@/lib/socialProviders'

describe('socialProviders', () => {
  afterEach(() => {
    delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS
  })

  it('turns neither native sign-in on when the build names no provider', () => {
    expect(googleSignInEnabled()).toBe(false)
    expect(appleSignInEnabled()).toBe(false)
  })

  it('turns on only the providers the build names, ignoring the ones with no native SDK', () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'github, apple ,openid_connect'

    expect(googleSignInEnabled()).toBe(false)
    expect(appleSignInEnabled()).toBe(true)
  })

  it('matches a whole provider id, not a part of one', () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'googleplus,apple_id'

    expect(googleSignInEnabled()).toBe(false)
    expect(appleSignInEnabled()).toBe(false)
  })

  it('turns google on by its own id', () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'google'

    expect(googleSignInEnabled()).toBe(true)
  })

  it('turns no native sign-in on while social login is switched off, whatever the build names', () => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS = 'google,apple'
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'false'

    expect(socialLoginIsOn()).toBe(false)
    expect(googleSignInEnabled()).toBe(false)
    expect(appleSignInEnabled()).toBe(false)
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
  })

  it('takes the answer given at generation when the build says nothing', () => {
    delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED

    expect(socialLoginIsOn()).toBe({{ "true" if cookiecutter.social_login == "on" else "false" }})
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
  })
})

describe('passwordsSignIn', () => {
  afterEach(() => {
    process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
  })

  it.each([
    ['false', true],
    ['true', false],
    [undefined, {{ 'false' if cookiecutter.social_login_only else 'true' }}],
  ])('reads EXPO_PUBLIC_SOCIAL_LOGIN_ONLY=%s, defaulting to the generated answer', (value, signIn) => {
    if (value === undefined) delete process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY
    else process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = value

    expect(passwordsSignIn()).toBe(signIn)
  })
})
