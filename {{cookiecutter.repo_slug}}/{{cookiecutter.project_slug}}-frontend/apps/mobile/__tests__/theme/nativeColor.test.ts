import { nativeColor } from '@/theme/nativeColor'

describe('nativeColor', () => {
  it.each([
    ['oklch(0.554 0.046 257.417)', '#62748eff'],
    ['oklch(62.796% 0.25768 29.2339deg)', '#ff0000ff'],
    ['oklch(0.86644 0.294827 142.4953)', '#00ff00ff'],
    ['oklch(0.452014 0.313214 264.052)', '#0000ffff'],
    ['oklch(0.145 0 0)', '#0a0a0aff'],
    ['oklch(1 0 0 / 10%)', '#ffffff1a'],
    ['oklch( 0 0 0 / 0.5 )', '#00000080'],
    ['oklch(0.554  0.046  257.417/50%)', '#62748e80'],
    // More than a screen can show, so as near as it can.
    ['oklch(0.723 0.219 149.579)', '#00c950ff'],
  ])('writes %s as %s', (css, native) => {
    expect(nativeColor(css)).toBe(native)
  })

  it.each(['#036307', 'rgb(3 99 7)', 'hsl(122 94% 20%)', 'red', 'x oklch(1 0 0)', 'oklch(1 0 0) x'])(
    'leaves %s as it is',
    (color) => {
      expect(nativeColor(color)).toBe(color)
    }
  )
})
