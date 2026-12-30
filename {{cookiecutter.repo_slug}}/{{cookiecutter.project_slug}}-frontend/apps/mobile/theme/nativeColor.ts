const OKLCH = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+([\d.]+)(?:deg)?\s*(?:\/\s*([\d.]+)(%?)\s*)?\)$/

const share = (value: string, percent: string) => Number(value) / (percent ? 100 : 1)
const byte = (value: number) =>
  Math.round(Math.min(Math.max(value, 0), 1) * 255)
    .toString(16)
    .padStart(2, '0')

// A light's own amount, as a screen's: https://www.w3.org/TR/css-color-4/#color-conversion-code
const gamma = (light: number) => (light <= 0.0031308 ? light * 12.92 : 1.055 * light ** (1 / 2.4) - 0.055)

/** `color` as React Native can read it, which knows every way CSS writes one but `oklch()`, what shadcn's are in. */
export function nativeColor(color: string): string {
  const parts = OKLCH.exec(color)
  if (!parts) return color
  const [, lightness, percent, chroma, degrees, alpha = '1', alphaPercent = ''] = parts
  const l = share(lightness, percent)
  const hue = (Number(degrees) * Math.PI) / 180
  const a = Number(chroma) * Math.cos(hue)
  const b = Number(chroma) * Math.sin(hue)
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lights = [
    4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short,
    -1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short,
    -0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short,
  ]
  return `#${[...lights.map(gamma), share(alpha, alphaPercent)].map(byte).join('')}`
}
