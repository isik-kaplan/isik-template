import { onCookieCard, openCookieCard } from '@/lib/cookieCard'

import { expect, it, vi } from 'vitest'

it('tells whoever listens each time the card is asked for, until they stop', () => {
  const asked = vi.fn()
  const stop = onCookieCard(asked)
  openCookieCard()
  openCookieCard()
  stop()
  openCookieCard()

  expect(asked).toHaveBeenCalledTimes(2)
})
