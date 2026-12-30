/** What packages/brand/theme.json holds: shadcn's own `cssVars`, so a theme made for it can be pasted in. */
export type BrandTheme = { cssVars: { light: Record<string, string>; dark: Record<string, string> } }

// Three times over, to win against the look globals.css gives the admin; and wherever that look is set.
const HERE = ':root:root:root'
const OTHER = { light: 'dark', dark: 'light' } as const

function rule(values: Record<string, string>, select: (root: string) => string): string {
  const written = Object.entries(values).map(([name, value]) => `--${name}:${value}`)
  return written.length > 0 ? `${select(HERE)},${select(HERE)} [data-surface]{${written.join(';')}}` : ''
}

/** The project's own colours, over the neutral ones: each scheme's in that scheme alone. */
export function brandThemeCss({ cssVars }: BrandTheme): string {
  // shadcn gives the radius with the light colours, for both.
  const { radius, ...light } = cssVars.light
  const schemes = Object.entries({ light, dark: cssVars.dark }) as ['light' | 'dark', Record<string, string>][]
  return [
    radius === undefined ? '' : rule({ radius }, (root) => root),
    ...schemes.flatMap(([scheme, values]) => {
      const unlessPicked = rule(values, (root) => `${root}:not([data-theme="${OTHER[scheme]}"])`)
      return [
        unlessPicked && `@media (prefers-color-scheme:${scheme}){${unlessPicked}}`,
        rule(values, (root) => `${root}[data-theme="${scheme}"]`),
      ]
    }),
  ].join('')
}
