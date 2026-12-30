import { palettes, themed } from '@/theme/colors'

import fc from 'fast-check'

const color = fc.stringMatching(/^#[0-9a-f]{6}$/)
const NAMES = {
  background: 'background',
  foreground: 'text',
  'muted-foreground': 'muted',
  primary: 'primary',
  'primary-foreground': 'onPrimary',
  destructive: 'error',
  border: 'border',
} as const

describe("a project's own colours", () => {
  it('take the place of those they name, and of no other', () => {
    const named = fc.dictionary(fc.constantFrom(...Object.keys(NAMES), 'ring', 'sidebar'), color)
    fc.assert(
      fc.property(fc.constantFrom('light' as const, 'dark' as const), named, (scheme, theme) => {
        const before = palettes[scheme]
        const expected = Object.fromEntries(
          Object.entries(NAMES).map(([name, key]) => [key, theme[name] ?? before[key]])
        )
        expect(themed(before, theme)).toEqual(expected)
      }),
      { examples: [['light', { primary: '#036307', ring: '#000000' }]] }
    )
  })
})
