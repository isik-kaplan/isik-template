// Native modules with no JS fallback, mocked once for both suites. Add the next one here, not per test.
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default)
// The real SDK starts native crash handlers; tests only need to see what it was given.
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), wrap: (component) => component }))
{%- if cookiecutter.billing != "excluded" %}
// RevenueCat's SDK is native through and through; lib/purchases.ts hands it to @isikk/core, whose tests cover it.
jest.mock('react-native-purchases', () => ({ __esModule: true, default: {} }))
{%- endif %}
