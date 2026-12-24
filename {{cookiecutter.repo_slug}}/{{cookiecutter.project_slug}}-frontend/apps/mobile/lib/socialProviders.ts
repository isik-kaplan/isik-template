// Only google and apple have a native sign-in here (lib/nativeSignIn.ts), whatever else the backend offers.
// This variable says whether the backend has the provider configured.
function configured(id: string): boolean {
  if (!socialLoginIsOn()) return false
  const providers: string[] | undefined = process.env.EXPO_PUBLIC_SOCIAL_LOGIN_PROVIDERS?.split(',')
  return providers?.some((provider) => provider.trim() === id) ?? false
}

// EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED, the backend's SOCIAL_LOGIN__ENABLED; unset, the answer given at generation.
// Off, no provider is offered or linked.
export function socialLoginIsOn(): boolean {
  return (process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED ?? '{{ "true" if cookiecutter.social_login == "on" else "false" }}') === 'true'
}

// EXPO_PUBLIC_SOCIAL_LOGIN_ONLY, the backend's SOCIAL_LOGIN__ONLY: off, a password signs in, signs up and resets here.
export function passwordsSignIn(): boolean {
  return (process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY ?? '{{ cookiecutter.social_login_only|lower }}') !== 'true'
}

export function googleSignInEnabled(): boolean {
  return configured('google')
}

export function appleSignInEnabled(): boolean {
  return configured('apple')
}

// The link Android's browser comes home by once Apple has answered; the backend sends it (apple_in_browser).
export const APPLE_RETURN = '{{ cookiecutter.project_slug }}://apple'
