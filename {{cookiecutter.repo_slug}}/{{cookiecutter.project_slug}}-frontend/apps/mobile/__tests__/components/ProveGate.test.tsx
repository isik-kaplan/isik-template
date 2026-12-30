import { ProveGate } from '@/components'

import { askToProve, settleProving } from '@/lib/proving'

import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { BackHandler, StyleSheet, Text } from 'react-native'

jest.mock('@/lib/session', () => ({
  getAuthApi: () => ({
    session: async () => ({ data: { data: { user: { email: 'ada@example.test' } } } }),
    authenticators: async () => ({ data: { data: [] } }),
  }),
}))

const behind = () => screen.getByTestId('app-behind-proving', { includeHiddenElements: true })
const isAway = () => StyleSheet.flatten(behind().props.style).display === 'none'

/** What the act asking hears, once it has. */
async function asked() {
  await render(
    <ProveGate>
      <Text testID="form">typed</Text>
    </ProveGate>
  )
  expect(StyleSheet.flatten(behind().props.style)).toEqual({ flex: 1 })
  const heard: { proved?: boolean } = {}
  await act(async () => {
    void askToProve().then((proved) => (heard.proved = proved))
  })
  expect(await screen.findByTestId('prove-form')).toBeTruthy()
  // Still there, with everything typed.
  expect(isAway()).toBe(true)
  expect(screen.getByTestId('form', { includeHiddenElements: true })).toBeTruthy()
  return heard
}

describe('ProveGate', () => {
  it('is no more than the app while nothing asks, and takes its place until proved', async () => {
    const heard = await asked()
    // A second act refused meanwhile waits on the same proof.
    const second = askToProve()
    await act(async () => settleProving(true))

    expect(await second).toBe(true)
    expect(heard.proved).toBe(true)
    expect(screen.queryByTestId('prove-form')).toBeNull()
    expect(isAway()).toBe(false)
  })

  it('gives up on Cancel', async () => {
    const heard = await asked()
    await fireEvent.press(screen.getByTestId('prove-cancel'))

    expect(heard.proved).toBe(false)
    expect(isAway()).toBe(false)
  })

  it("gives up on the phone's own way back, which it leaves alone otherwise", async () => {
    const remove = jest.fn()
    const listen = jest.spyOn(BackHandler, 'addEventListener').mockReturnValue({ remove })
    const heard = await asked()
    expect(listen).toHaveBeenCalledTimes(1)
    const [event, back] = listen.mock.calls[0]

    let handled: boolean | null | undefined
    await act(async () => {
      handled = back({} as never)
    })

    expect([event, handled, heard.proved]).toEqual(['hardwareBackPress', true, false])
    expect(remove).toHaveBeenCalledTimes(1)
    listen.mockRestore()
  })

  it('hears nothing of the way back while nothing asks', async () => {
    const listen = jest.spyOn(BackHandler, 'addEventListener')
    await render(
      <ProveGate>
        <Text>typed</Text>
      </ProveGate>
    )
    expect(listen).not.toHaveBeenCalled()
    listen.mockRestore()
  })

  it('does nothing when there is nothing to settle', () => {
    expect(() => settleProving(true)).not.toThrow()
  })
})
