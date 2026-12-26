import { WaitingNote } from '@/components'

import type { Entry } from '@isikk/core/sync'
import { render, screen } from '@testing-library/react-native'

const entry = (id: number, state: Entry['state']) => ({ id, state }) as unknown as Entry

describe('WaitingNote', () => {
  it.each([
    [['pending'], "Waiting: takes effect when you're online"],
    [['pending', 'conflict'], 'Also changed somewhere else. Choose which one to keep on the Working offline page.'],
  ] as const)('says what a row with %j changes waits for, one to answer before the rest', async (states, words) => {
    await render(<WaitingNote testID="note" entries={states.map((state, id) => entry(id, state))} />)
    expect(screen.getByTestId('note').props.children).toBe(words)
  })

  it('says nothing of a row with nothing waiting', async () => {
    await render(<WaitingNote testID="note" entries={[]} />)
    expect(screen.queryByTestId('note')).toBeNull()
  })
})
