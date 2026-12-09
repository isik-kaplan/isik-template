import { selfDeletionIsOn } from '@/lib/selfDeletion'

describe('selfDeletionIsOn', () => {
  const before = process.env.EXPO_PUBLIC_SELF_DELETION
  afterEach(() => {
    if (before === undefined) delete process.env.EXPO_PUBLIC_SELF_DELETION
    else process.env.EXPO_PUBLIC_SELF_DELETION = before
  })

  it.each([
    [undefined, true],
    ['true', true],
    ['false', false],
    ['', false],
  ])('reads %p as %p', (value, on) => {
    if (value === undefined) delete process.env.EXPO_PUBLIC_SELF_DELETION
    else process.env.EXPO_PUBLIC_SELF_DELETION = value

    expect(selfDeletionIsOn()).toBe(on)
  })
})
