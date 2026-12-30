import { brandThemeCss } from '@/lib/brandTheme'

import { describe, expect, it } from 'vitest'

const css = (light: Record<string, string>, dark: Record<string, string> = {}) =>
  brandThemeCss({ cssVars: { light, dark } })

describe('brandThemeCss', () => {
  it('says nothing while a project names no colour', () => {
    expect(css({})).toBe('')
  })

  it("gives each scheme's colours to that scheme alone, whether the device asks for it or the person does", () => {
    const root = ':root:root:root'
    const either = (root: string, rule: string) => `${root},${root} [data-surface]{${rule}}`
    expect(css({ primary: 'red', ring: 'blue' }, { primary: 'pink' })).toBe(
      `@media (prefers-color-scheme:light){${either(`${root}:not([data-theme="dark"])`, '--primary:red;--ring:blue')}}` +
        either(`${root}[data-theme="light"]`, '--primary:red;--ring:blue') +
        `@media (prefers-color-scheme:dark){${either(`${root}:not([data-theme="light"])`, '--primary:pink')}}` +
        either(`${root}[data-theme="dark"]`, '--primary:pink')
    )
  })

  it('gives the radius to both, as shadcn writes it once', () => {
    expect(css({ radius: '1rem' })).toBe(':root:root:root,:root:root:root [data-surface]{--radius:1rem}')
  })
})
