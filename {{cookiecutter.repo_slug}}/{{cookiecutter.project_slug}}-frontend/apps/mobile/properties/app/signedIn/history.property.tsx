import ProfileHistory from '@/app/(authenticated)/profile/history'

import { held, json, serve } from '../../support/signedIn/server'
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'

const event = fc.record({
  action: fc.constantFrom('insert', 'update', 'delete', 'merge'),
  changes: fc.option(fc.dictionary(fc.constantFrom('email', 'first_name', 'updated_at', 'nickname'), fc.constant(1)), {
    nil: null,
  }),
  support_by: fc.option(fc.constantFrom('Ada', 'Grace'), { nil: null }),
  event_created_at: fc
    .date({ min: new Date('2000-01-01'), max: new Date('2100-01-01'), noInvalidDate: true })
    .map((at) => at.toISOString()),
})

describe('the account history screen', () => {
  it('lists every page in order, a page each time older events are asked for, and asks no further', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.array(event, { maxLength: 3 }), { minLength: 1, maxLength: 4 }), async (pages) => {
        let id = 0
        const numbered = pages.map((events) => events.map((each) => ({ ...each, event_id: ++id })))
        // Pages are asked for one at a time, in order, so the nth history read is page n.
        let read = 0
        const calls = serve((call) =>
          call.path === '/v0/users/me/'
            ? json(200, { id: 'u1' })
            : json(200, { results: numbered[read++], total_pages: pages.length })
        )
        const view = await render(<ProfileHistory />)
        for (let shown = 1; shown < pages.length; shown++) {
          await fireEvent.press(await screen.findByTestId('profile-history-more'))
        }
        await waitFor(() => expect(calls.filter((call) => call.path.includes('history')).length).toBe(pages.length))

        const all = numbered.flat()
        await waitFor(() =>
          expect(screen.queryAllByTestId(/^history-\d+$/).map((row) => row.props.testID)).toEqual(
            all.map((each) => `history-${each.event_id}`)
          )
        )
        expect(screen.queryByTestId('profile-history-more')).toBeNull()
        expect(Boolean(screen.queryByTestId('profile-history-empty'))).toBe(all.length === 0)
        await view.unmount()
      })
    )
  })

  it('names each action, keeping one it has no label for as it came', async () => {
    await fc.assert(
      fc.asyncProperty(event, async (each) => {
        serve((call) =>
          call.path === '/v0/users/me/'
            ? json(200, { id: 'u1' })
            : json(200, { results: [{ ...each, event_id: 1 }], total_pages: 1 })
        )
        const view = await render(<ProfileHistory />)
        const labels: Record<string, string> = {
          insert: 'Account created',
          update: 'Account updated',
          delete: 'Account deleted',
        }
        await waitFor(() =>
          expect(screen.getByTestId('history-action-1').props.children).toBe(labels[each.action] ?? each.action)
        )
        await view.unmount()
      })
    )
  })

  it('shows an empty history, offering nothing older, when the account or its history cannot be read', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom('account', 'history'),
        fc.constantFrom(401, 404, 503),
        async (unread, status) => {
          // Only the account itself may still be read.
          const readable = (call: { path: string }) => call.path === '/v0/users/me/' && unread !== 'account'
          serve((call) => (readable(call) ? json(200, { id: 'u1' }) : json(status, {})))
          const view = await render(<ProfileHistory />)
          await waitFor(() => expect(screen.getByTestId('profile-history-empty')).toBeTruthy())
          expect(screen.queryByTestId('profile-history-more')).toBeNull()
          await view.unmount()
        }
      )
    )
  })

  it('shows nothing it hears after the screen has gone', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(event, { minLength: 1, maxLength: 3 }), async (events) => {
        const answer = held<Response>()
        serve((call) => (call.path === '/v0/users/me/' ? json(200, { id: 'u1' }) : answer.promise))
        const view = await render(<ProfileHistory />)
        await view.unmount()
        answer.release(
          json(200, { results: events.map((each, at) => ({ ...each, event_id: at + 1 })), total_pages: 1 })
        )
        await new Promise((settle) => setTimeout(settle, 0))
        expect(screen.queryByTestId('history-1')).toBeNull()
      })
    )
  })
})
