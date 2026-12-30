/** Every place the cookie card can lie: a corner, or the middle of a side. On a phone it takes the width either way. */
export const PLACES = {
  'top-left': 'sm:top-6 sm:left-6',
  top: 'sm:top-6 sm:left-1/2 sm:-translate-x-1/2',
  'top-right': 'sm:top-6 sm:right-6',
  left: 'sm:top-1/2 sm:left-6 sm:-translate-y-1/2',
  right: 'sm:top-1/2 sm:right-6 sm:-translate-y-1/2',
  'bottom-left': 'sm:bottom-6 sm:left-6',
  bottom: 'sm:bottom-6 sm:left-1/2 sm:-translate-x-1/2',
  'bottom-right': 'sm:right-6 sm:bottom-6',
} as const

/** Where it lies: any of the above. */
export const COOKIE_CARD_PLACE: keyof typeof PLACES = 'bottom-right'
