import { useKeepCopy } from '@/lib/useKeepCopy'

import { renderHook } from '@testing-library/react-native'
import { AppState } from 'react-native'

const mockKeepCopy = jest.fn()
jest.mock('@/lib/offline', () => ({ keepCopy: () => mockKeepCopy() }))

const removed = jest.fn()
let hear: (state: string) => void
beforeEach(() => {
  jest.clearAllMocks()
  mockKeepCopy.mockResolvedValue(undefined)
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, listener: typeof hear) => {
    hear = listener
    return { remove: removed }
  }) as unknown as typeof AppState.addEventListener)
})
type Props = { signedIn: boolean | null }

it('looks at the copy once signed in, and again each time the app comes back in front', async () => {
  const start: Props = { signedIn: null }
  const { rerender, unmount } = await renderHook(({ signedIn }: Props) => useKeepCopy(signedIn), {
    initialProps: start,
  })
  expect(mockKeepCopy).not.toHaveBeenCalled()
  expect(AppState.addEventListener).not.toHaveBeenCalled()
  await rerender({ signedIn: true })
  expect(mockKeepCopy).toHaveBeenCalledTimes(1)
  expect(AppState.addEventListener).toHaveBeenCalledWith('change', expect.any(Function))
  hear('background')
  expect(mockKeepCopy).toHaveBeenCalledTimes(1)
  hear('active')
  expect(mockKeepCopy).toHaveBeenCalledTimes(2)
  await unmount()
  expect(removed).toHaveBeenCalledTimes(1)
})

it('goes on when the copy could not be opened', async () => {
  mockKeepCopy.mockRejectedValue(new Error('The keychain is locked'))
  await renderHook(() => useKeepCopy(true))
  await new Promise((settle) => setTimeout(settle, 0))
  expect(mockKeepCopy).toHaveBeenCalledTimes(1)
})
