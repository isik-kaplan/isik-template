import { ANALYTICS_TOOLS, NAME_REQUIREMENTS } from '@/config/public'

import { test } from '@fast-check/vitest'
import fc from 'fast-check'
import { describe, expect, vi } from 'vitest'

// PublicConfigScript, unused here, awaits next/server's connection().
vi.mock('next/server', () => ({ connection: vi.fn() }))

describe('the public config', () => {
  test.prop([fc.oneof(fc.constantFrom<string>(...ANALYTICS_TOOLS), fc.string()), fc.oneof(fc.webUrl(), fc.string())], {
    examples: [
      ['none', ''],
      ['google', 'https://stats.example.test'],
      ['matomo', ''],
      ['umami', 'stats.example.test'],
    ],
  })(
    'takes an analytics tool that is one and a host with its scheme, and refuses anything else',
    async (tool, host) => {
      vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
      vi.stubEnv('{{ cookiecutter.config_prefix }}__ANALYTICS__TOOL', tool)
      vi.stubEnv('{{ cookiecutter.config_prefix }}__ANALYTICS__HOST', host)
      vi.resetModules()
      try {
        const { CONFIG } = await import('@/config/public')
        if (!(ANALYTICS_TOOLS as readonly string[]).includes(tool)) {
          expect(() => CONFIG.ANALYTICS).toThrow(`ANALYTICS__TOOL is ${JSON.stringify(tool)}`)
        } else if (host && !/^https?:\/\/[^/]/.test(host)) {
          expect(() => CONFIG.ANALYTICS).toThrow(`ANALYTICS__HOST is ${JSON.stringify(host)}`)
        } else {
          expect(CONFIG.ANALYTICS).toEqual({ TOOL: tool, SITE: '', HOST: host })
        }
      } finally {
        vi.unstubAllEnvs()
        vi.resetModules()
      }
    }
  )

  test.prop([fc.oneof(fc.constantFrom<string>(...NAME_REQUIREMENTS), fc.string())])(
    'takes a name requirement that is one, and refuses anything else by name',
    async (value) => {
      vi.stubEnv('{{ cookiecutter.config_prefix }}__DOMAIN', 'example.test')
      vi.stubEnv('{{ cookiecutter.config_prefix }}__ACCOUNTS__NAME_REQUIREMENT', value)
      vi.resetModules()
      try {
        const { CONFIG } = await import('@/config/public')
        if ((NAME_REQUIREMENTS as readonly string[]).includes(value)) {
          expect(CONFIG.ACCOUNTS.NAME_REQUIREMENT).toBe(value)
        } else {
          expect(() => CONFIG.ACCOUNTS.NAME_REQUIREMENT).toThrow(
            `ACCOUNTS__NAME_REQUIREMENT is ${JSON.stringify(value)}`
          )
        }
      } finally {
        vi.unstubAllEnvs()
        vi.resetModules()
      }
    }
  )
})
