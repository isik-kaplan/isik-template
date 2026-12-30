import { nativeColor } from '@/theme/nativeColor'

import fc from 'fast-check'

const decimal = (min: number, max: number) => fc.integer({ min: min * 1000, max: max * 1000 }).map((n) => n / 1000)
const channels = (hex: string) => hex.match(/[0-9a-f]{2}/g)!.map((pair) => parseInt(pair, 16))

describe('a colour React Native can read', () => {
  it('is a grey for every lightness without chroma, brighter the lighter it is, however it is written', () => {
    fc.assert(
      fc.property(decimal(0, 1), decimal(0, 1), decimal(0, 360), decimal(0, 1), (one, other, hue, alpha) => {
        const [dark, light] = [one, other].sort((a, b) => a - b)
        const native = (lightness: number) => channels(nativeColor(`oklch(${lightness} 0 ${hue} / ${alpha})`))
        const [red, green, blue, opacity] = native(light)
        expect(Math.max(red, green, blue) - Math.min(red, green, blue)).toBeLessThanOrEqual(1)
        expect(opacity).toBe(Math.round(alpha * 255))
        expect(native(dark)[0]).toBeLessThanOrEqual(red)
      }),
      {
        examples: [
          [0, 1, 0, 1],
          [0.001, 0.9, 180, 0.5],
        ],
      }
    )
  })

  it('is the same in percent and with its degrees named, opaque where nothing else is said', () => {
    fc.assert(
      fc.property(decimal(0, 1), decimal(0, 0.4), decimal(0, 360), (lightness, chroma, hue) => {
        const plain = nativeColor(`oklch(${lightness} ${chroma} ${hue})`)
        expect(plain).toMatch(/^#[0-9a-f]{6}ff$/)
        expect(nativeColor(`oklch(${Number((lightness * 100).toFixed(3))}% ${chroma} ${hue}deg / 100%)`)).toBe(plain)
      })
    )
  })

  it('is left alone when written any other way', () => {
    fc.assert(
      fc.property(fc.stringMatching(/^#[0-9a-f]{6}$/), (color) => {
        expect(nativeColor(color)).toBe(color)
      })
    )
  })
})
