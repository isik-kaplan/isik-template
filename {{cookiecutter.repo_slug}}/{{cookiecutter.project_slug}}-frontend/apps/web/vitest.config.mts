import { SERVER_TEST_FILES } from './vitest.server-tests'
import react from '@vitejs/plugin-react'
import { statSync } from 'fs'
import path from 'path'
import { configDefaults, defineConfig } from 'vitest/config'
import { BaseSequencer, type TestSpecification } from 'vitest/node'

// A date renders in the machine's own language and time zone. Pinned here, before any worker starts, so a test
// reads it as CI's container does on every machine. vitest.properties.config.mts imports this file too.
process.env.TZ = 'UTC'
process.env.LC_ALL = 'en_US.UTF-8'

// Smallest test files first: a mutant usually dies to its own file's unit test, and run last that
// test can outlast Stryker's timeout, counting the mutant alive. The config's tests come before all:
// nearly every module reads the config at import, so Stryker runs every test for each of its mutants
// and only an early failure stops the rest. That stop reaches only the project it happens in, so the
// public config's test is a browser one: among the server's few, the whole browser project followed.
const CONFIG_TESTS = `${path.sep}src${path.sep}__tests__${path.sep}config${path.sep}`

class NarrowestFirst extends BaseSequencer {
  async sort(files: TestSpecification[]) {
    const rank = (file: TestSpecification) => (file.moduleId.includes(CONFIG_TESTS) ? 0 : 1)
    const size = (file: TestSpecification) => statSync(file.moduleId).size
    return [...files].sort((a, b) => rank(a) - rank(b) || size(a) - size(b) || a.moduleId.localeCompare(b.moduleId))
  }
}

// Everything but the environment; exported for `scripts/server-test-candidates.mjs`.
export const sharedPlugins = [react()]

export const sharedResolve = { alias: { '@': path.resolve(__dirname, './src') } }

export default defineConfig({
  plugins: sharedPlugins,
  test: {
    // Two environments: jsdom hands server code globals production never has (vitest.server-tests.ts).
    projects: [
      { extends: true, test: { name: 'server', environment: 'node', include: SERVER_TEST_FILES } },
      // `exclude` replaces the default rather than adding to it, so the default is carried over.
      {
        extends: true,
        test: {
          name: 'browser',
          environment: 'jsdom',
          // The property suite has its own config and coverage (vitest.properties.config.mts).
          exclude: [...configDefaults.exclude, ...SERVER_TEST_FILES, 'properties/**'],
        },
      },
    ],
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./vitest.setup.ts'],
    // The one setting without a default.
    env: { {{ cookiecutter.config_prefix }}__DOMAIN: 'test-project.test' },
    // fast-check's test.prop renders many cases in one test; 5s leaves no headroom on a loaded runner.
    testTimeout: 15_000,
    sequence: { sequencer: NarrowestFirst },
    // Externalized, @isikk/core's own "next/server" import would bypass vi.mock().
    server: { deps: { inline: ['@isikk/core'] } },
    coverage: {
      provider: 'v8',
      // `all`, so a file no test imports shows as 0% rather than vanishing.
      all: true,
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      // The Sentry entry points hand it options and call nothing of ours; Next runs them, no test does.
      exclude: [
        'src/**/*.d.ts',
        'src/__tests__/**',
        'src/instrumentation*.ts',
        'src/sentry.*.config.ts',
        // Read by the Next compiler at build, never executed; tests stand in for next/font entirely.
        'src/app/fonts.ts',
      ],
      // No threshold: packages/mutation-check/check-coverage.mjs enforces it against coverage-exemptions.json.
      reporter: ['text', 'html', 'json'],
    },
  },
  resolve: sharedResolve,
})
