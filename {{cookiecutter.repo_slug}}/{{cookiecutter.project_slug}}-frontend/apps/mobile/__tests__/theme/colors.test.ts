import { palettes, themed } from '@/theme/colors'

// A project's own colours are no reason for this to fail.
jest.mock('@{{ cookiecutter.repo_slug }}/brand/theme.json', () => ({
  cssVars: { light: {}, dark: { primary: 'oklch(0.554 0.046 257.417)' } },
}))

describe('palettes', () => {
  it('gives light and dark the same keys, so a component reads one shape', () => {
    expect(Object.keys(palettes.dark)).toEqual(Object.keys(palettes.light))
  })

  it('is neutral but for what the theme names', () => {
    expect(palettes).toEqual({
      light: {
        background: '#ffffff',
        text: '#111111',
        muted: '#666666',
        primary: '#111111',
        onPrimary: '#ffffff',
        error: '#c62828',
        border: '#e0e0e0',
      },
      dark: {
        background: '#121212',
        text: '#ededed',
        muted: '#a0a0a0',
        primary: '#62748eff',
        onPrimary: '#121212',
        error: '#ef5350',
        border: '#333333',
      },
    })
  })

  it("takes a theme's colours by the names shadcn has for them, and leaves out what it doesn't use", () => {
    const named = {
      background: 'a',
      foreground: 'b',
      'muted-foreground': 'c',
      primary: 'oklch(1 0 0)',
      'primary-foreground': 'd',
      destructive: 'e',
      border: 'f',
      ring: 'g',
    }
    expect(themed(palettes.light, named)).toEqual({
      background: 'a',
      text: 'b',
      muted: 'c',
      primary: '#ffffffff',
      onPrimary: 'd',
      error: 'e',
      border: 'f',
    })
  })
})
