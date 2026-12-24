/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Sentry's own packages are ES modules too, and the tests of what it sends run the real one.
  transformIgnorePatterns: require('jest-expo/jest-preset').transformIgnorePatterns.map((pattern) =>
    pattern.replace('@sentry/react-native', '@sentry')
  ),
  // Absolute paths: Stryker loads the environment itself, without <rootDir>.
  testEnvironment: require.resolve('./jest/StopAtFirstKillEnvironment.js'),
  testSequencer: require.resolve('./jest/NarrowestFirstSequencer.js'),
  // Added to jest-expo's own setup files, not in place of them.
{%- if cookiecutter.legal_documents != "excluded" %}
  setupFiles: [
    require.resolve('./jest/nativeMocks.js'),
    require.resolve('./jest/passwordsSignIn.js'),
    require.resolve('./jest/legalDocuments.js'),
  ],
{%- else %}
  setupFiles: [require.resolve('./jest/nativeMocks.js'), require.resolve('./jest/passwordsSignIn.js')],
{%- endif %}
  // The property suite has its own config and coverage (jest.properties.config.js).
  testPathIgnorePatterns: ['/node_modules/', '<rootDir>/properties/'],
  // A slow CI runner can take 5s to load a test file cold, which would kill a mutant for nothing. Kept below
  // Stryker's 15s floor, so a mutant that hangs is still a kill rather than a timeout.
  testTimeout: 10000,
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/$1',
  },
  collectCoverageFrom: [
    'app/**/*.{ts,tsx}',
    'lib/**/*.{ts,tsx}',
    'components/**/*.{ts,tsx}',
    'theme/**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/__tests__/**',
  ],
  // No threshold: check-coverage.mjs reads the 'json' report against coverage-exemptions.json.
  coverageReporters: ['text', 'html', 'json'],
}
