import { sentryOptions, startSentry } from '@/lib/sentry'

import * as Sentry from '@sentry/react-native'

// Before any test starts it too.
const startedOnLoad = [...jest.mocked(Sentry.init).mock.calls]

describe('sentryOptions', () => {
  // Set and put back one by one: Expo's transform reads the original process.env, so replacing it changes nothing.
  const { EXPO_PUBLIC_SENTRY_DSN, EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE, EXPO_PUBLIC_API_ORIGIN } = process.env
  const saved = { EXPO_PUBLIC_SENTRY_DSN, EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE, EXPO_PUBLIC_API_ORIGIN }

  afterEach(() => {
    // Assigning undefined would store the string "undefined".
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  })

  it('is off, sampling nothing, while no DSN is set', () => {
    delete process.env.EXPO_PUBLIC_SENTRY_DSN
    delete process.env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE
    expect(sentryOptions()).toEqual({
      dsn: undefined,
      enabled: false,
      tracesSampleRate: 0,
      tracePropagationTargets: [],
      enableNetworkBreadcrumbs: false,
    })
  })

  it('reports to the DSN at the configured rate once set', () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@errors.example.test/1'
    process.env.EXPO_PUBLIC_SENTRY_TRACES_SAMPLE_RATE = '0.25'
    process.env.EXPO_PUBLIC_API_ORIGIN = 'https://api.example.test'
    expect(sentryOptions()).toMatchObject({
      dsn: 'https://key@errors.example.test/1',
      enabled: true,
      tracesSampleRate: 0.25,
    })
  })

  it("sends the trace header to this deployment's API only", () => {
    process.env.EXPO_PUBLIC_SENTRY_DSN = 'https://key@errors.example.test/1'
    process.env.EXPO_PUBLIC_API_ORIGIN = 'https://api.example.test'
    expect(sentryOptions().tracePropagationTargets).toEqual(['https://api.example.test'])
  })

  it("lets the app open beside Metro's dev server, where the SDK starts no client", () => {
    jest.mocked(Sentry.getClient).mockReturnValueOnce(undefined)

    expect(() => startSentry(sentryOptions())).not.toThrow()
  })

  it('starts Sentry with those options when the app loads', () => {
    expect(startedOnLoad).toEqual([[expect.objectContaining({ enabled: expect.any(Boolean) })]])
  })
})
