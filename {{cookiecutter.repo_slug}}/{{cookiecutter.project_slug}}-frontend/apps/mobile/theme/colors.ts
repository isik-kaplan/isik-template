import theme from '@{{ cookiecutter.repo_slug }}/brand/theme.json'

import { nativeColor } from './nativeColor'

// Same keys in both, so a component reads one shape whatever the scheme.
const neutral = {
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
    primary: '#ededed',
    onPrimary: '#121212',
    error: '#ef5350',
    border: '#333333',
  },
} as const

export type Palette = { [K in keyof (typeof neutral)['light']]: string }

// What each colour here is called in the theme the website shares, which is shadcn's.
const NAMES: Record<keyof Palette, string> = {
  background: 'background',
  text: 'foreground',
  muted: 'muted-foreground',
  primary: 'primary',
  onPrimary: 'primary-foreground',
  error: 'destructive',
  border: 'border',
}

/** `palette` with what a theme names in place of its own. */
export function themed(palette: Palette, named: Record<string, string>): Palette {
  const all = { ...palette }
  for (const [key, name] of Object.entries(NAMES) as [keyof Palette, string][])
    if (name in named) all[key] = nativeColor(named[name])
  return all
}

/** The project's colours from packages/brand/theme.json over the neutral ones. */
export const palettes = {
  light: themed(neutral.light, theme.cssVars.light),
  dark: themed(neutral.dark, theme.cssVars.dark),
}
