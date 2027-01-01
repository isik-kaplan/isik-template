import { vi } from 'vitest'

/** A canvas for jsdom, which has none: `painted` lists each picture put on one, until vitest restores its mocks. */
export function standInCanvas() {
  const painted: {
    canvas: HTMLCanvasElement
    width: number
    height: number
    pixels: Uint8ClampedArray
    at: number[]
  }[] = []
  vi.stubGlobal(
    'ImageData',
    class {
      constructor(
        readonly data: Uint8ClampedArray,
        readonly width: number,
        readonly height: number
      ) {}
    }
  )
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
    this: HTMLCanvasElement,
    kind: string
  ) {
    if (kind !== '2d') return null
    return {
      putImageData: ({ data, width, height }: ImageData, ...at: number[]) =>
        painted.push({ canvas: this, width, height, pixels: data as Uint8ClampedArray, at }),
    } as unknown as CanvasRenderingContext2D
  } as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (this: HTMLCanvasElement) {
    return `data:${this.width}x${this.height}`
  })
  return painted
}
