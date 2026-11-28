import Login from '@/app/login'
import Signup from '@/app/signup'

import { allauth, json } from '../../support/auth/allauth'
import { forgetNavigation } from '../../support/navigation'
import { kept } from '../../support/store'
import { render, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

// What allauth's /config can say, a failed answer, or none at all: only an outright "closed" closes anything.
const answer = fc.constantFrom('open', 'closed', 'failed', 'unreachable')

function answering(said: string) {
  return allauth(async () => {
    if (said === 'unreachable') throw new TypeError('Network request failed')
    if (said === 'failed') return json(500, { status: 500, errors: [] })
    return json(200, { status: 200, data: { account: { is_open_for_signup: said === 'open' } } })
  })
}

describe('whether signups are open', () => {
  it.each([
    ['login', Login],
    ['signup', Signup],
  ] as const)(
    'is asked of allauth on the %s screen, and only a closed answer takes signup away',
    async (name, Screen) => {
      await fc.assert(
        fc.asyncProperty(answer, async (said) => {
          forgetNavigation()
          kept.clear()
          const sent = answering(said)
          const view = await render(<Screen />)
          await waitFor(() => expect(sent.map((one) => one.path)).toContain('/v0/app/config'))
          const closed = said === 'closed'
          if (name === 'login') {
            await waitFor(() => expect(view.queryByTestId('signup-link') === null).toBe(closed))
          } else {
            await waitFor(() => expect(view.queryByTestId('signup-closed') !== null).toBe(closed))
            expect(view.queryByTestId('signup-form') === null).toBe(closed)
          }
          await view.unmount()
        }),
        // Every answer, whatever the run's budget draws.
        { examples: [['open'], ['closed'], ['failed'], ['unreachable']] }
      )
    }
  )
})
