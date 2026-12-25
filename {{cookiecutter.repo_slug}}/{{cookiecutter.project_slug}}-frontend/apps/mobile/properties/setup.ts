import fc from 'fast-check'

// 50 runs for a developer and for CI alike: a number that differs between the two is one nobody can
// reason about, and a counterexample found only in a deeper run is one the gate never had. At 25, about one run of
// the suite in twenty drew none of some case and fell short of 100% coverage.
fc.configureGlobal({ numRuns: 50 })

process.env.EXPO_PUBLIC_AUTH_ORIGIN = 'http://auth.test-project.test'
process.env.EXPO_PUBLIC_API_ORIGIN = 'http://api.test-project.test'
{% if cookiecutter.social_login != "excluded" -%}
// Whatever the build holds; a property without passwords sets it to 'true' itself.
process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
{% endif -%}
{% if cookiecutter.legal_documents != "excluded" -%}
process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = 'true'
{% endif -%}

// Each property resets these itself, at the top of its predicate: a hook would run once for all 50 examples.
jest.mock('expo-router', () => {
  const { navigation, routeParams, routePath, routeSegments } = jest.requireActual('./support/navigation')
  const { createElement } = jest.requireActual('react')
  const { Text } = jest.requireActual('react-native')
  // Each stands in by saying where it would go, so a property reads the destination off the screen.
  const named = (testID: string) => (props: { href?: unknown; children?: unknown; testID?: string }) =>
    createElement(Text, { testID: props.testID ?? testID, accessibilityHint: String(props.href ?? '') }, props.children)
  return {
    router: navigation,
    useLocalSearchParams: () => routeParams.current,
    usePathname: () => routePath.current,
    useSegments: () => routeSegments.current,
    Link: named('link'),
    Redirect: named('redirect'),
    Slot: named('slot'),
    // Its options as the value, so a property reads what every route is drawn on.
    Stack: (props: { screenOptions?: unknown }) =>
      createElement(Text, { testID: 'stack', accessibilityValue: { text: JSON.stringify(props.screenOptions) } }),
  }
})

jest.mock('expo-secure-store', () => jest.requireActual('./support/store').secureStore)

jest.mock('expo-notifications', () => ({
  useLastNotificationResponse: () => null,
  requestPermissionsAsync: jest.fn(async () => ({ status: 'denied' })),
  getDevicePushTokenAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
}))
