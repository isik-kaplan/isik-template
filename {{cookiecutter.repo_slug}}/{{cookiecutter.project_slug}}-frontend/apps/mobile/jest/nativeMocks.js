// Native modules with no JS fallback, mocked once for both suites. Add the next one here, not per test.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)
// The stores' age ranges: nobody's law applies and nothing is shared unless a test says otherwise.
jest.mock('expo-age-range', () => ({
  isEligibleForAgeFeaturesAsync: jest.fn(async () => null),
  requestAgeSignalsAccessAsync: jest.fn(async () => null),
  requestAgeRangeAsync: jest.fn(async () => ({ lowerBound: null, upperBound: null })),
}))
// The real SDK starts native crash handlers; tests only need to see what it was given.
jest.mock('@sentry/react-native', () => ({
  init: jest.fn(),
  getClient: jest.fn(() => ({ getTransport: () => undefined })),
  wrap: (component) => component,
}))
{%- if cookiecutter.profile_photo != "excluded" %}
// The phone's photo picker, closed with nothing picked unless a test says otherwise.
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })) }))
{%- endif %}
{%- if cookiecutter.profile_photo != "excluded" or cookiecutter.data_export != "excluded" %}
// Files on the phone, which only remember where they are.
jest.mock('expo-file-system', () => ({
  File: class {
    constructor(...parts) {
      this.uri = parts.join('/')
    }
  },
  Directory: class {},
  Paths: { cache: 'file:///cache' },
}))
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
// RevenueCat's SDK is native through and through; lib/purchases.ts hands it to @isikk/core, whose tests cover it.
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }))
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
// SQLite is native: what a phone keeps to work offline is kept in memory, by the engine's own store for tests.
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(), deleteDatabaseAsync: jest.fn() }))
jest.mock('@isikk/core/sync', () => {
  const sync = jest.requireActual('@isikk/core/sync')
  const memory = sync.createMemoryAdapter()
  return { ...sync, createSQLiteAdapter: jest.fn(() => memory) }
})
{%- endif %}
