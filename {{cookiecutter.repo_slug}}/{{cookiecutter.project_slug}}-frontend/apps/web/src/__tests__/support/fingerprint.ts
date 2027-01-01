/** Everything in a picture or a list of numbers folded to one, so that one changed pixel tells. */
export function fingerprint(values: ArrayLike<number>): string {
  const bytes = new Uint8Array(values instanceof Uint8ClampedArray ? values : Float64Array.from(values).buffer)
  let hash = 0
  for (const byte of bytes) hash = (Math.imul(hash, 31) + byte) | 0
  return (hash >>> 0).toString(16).padStart(8, '0')
}
