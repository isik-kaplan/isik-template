/** window.Image as one whose picture is there at once: jsdom loads none, and the avatar shows one only once loaded. */
export class ResolvingImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 1
  complete = false
  set src(_value: string) {
    queueMicrotask(() => {
      this.complete = true
      this.onload?.()
    })
  }
}
