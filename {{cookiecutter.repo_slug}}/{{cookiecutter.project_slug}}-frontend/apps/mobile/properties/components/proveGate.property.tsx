import { ProveGate } from '@/components'

import * as proving from '@/lib/proving'

import { proving as stood } from '../support/navigation'
import { ok, serve } from '../support/signedIn/server'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import fc from 'fast-check'
import { BackHandler, Text } from 'react-native'

// The real ones here, which every other property stands in for.
for (const each of Object.values(stood)) each.mockRestore()

describe('the proof an act waits for', () => {
  it('is asked for once however many wait, and answers them all as it went', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener')
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 4 }),
        fc.constantFrom('proved', 'cancelled', 'back'),
        async (waiting, how) => {
          serve(({ path }) => ok(path.endsWith('/session') ? { user: { email: 'a@b.cd' } } : []))
          listen.mockClear()
          const view = await render(
            <ProveGate>
              <Text testID="form">typed</Text>
            </ProveGate>
          )
          // Nothing waits: settling is nobody's.
          proving.settleProving(true)
          expect(screen.queryByTestId('prove-form')).toBeNull()
          let answers: Promise<boolean>[] = []
          await act(async () => {
            answers = Array.from({ length: waiting }, () => proving.askToProve())
          })
          await waitFor(() => expect(screen.getByTestId('prove-form')).toBeTruthy())
          if (how === 'cancelled') await fireEvent.press(screen.getByTestId('prove-cancel'))
          else if (how === 'proved') await act(async () => proving.settleProving(true))
          else await act(async () => void listen.mock.calls.at(-1)![1]({} as never))

          expect(await Promise.all(answers)).toEqual(answers.map(() => how === 'proved'))
          expect(screen.queryByTestId('prove-form')).toBeNull()
          expect(screen.getByTestId('form')).toBeTruthy()
          await view.unmount()
        }
      ),
      {
        examples: [
          [1, 'proved'],
          [2, 'cancelled'],
          [1, 'back'],
        ],
      }
    )
  })
})
