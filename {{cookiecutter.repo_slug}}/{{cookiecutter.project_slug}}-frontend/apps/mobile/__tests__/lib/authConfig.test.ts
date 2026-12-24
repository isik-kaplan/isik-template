import { authConfig } from '@/lib/authConfig'

const mockConfig = jest.fn()
jest.mock('@/lib/session', () => ({ getAuthApi: () => ({ config: mockConfig }) }))

describe('authConfig', () => {
  it('asks once for everything that wants it at the same time, and afresh after', async () => {
    mockConfig.mockResolvedValueOnce('first').mockResolvedValueOnce('second')

    expect(await Promise.all([authConfig(), authConfig()])).toEqual(['first', 'first'])
    expect(mockConfig).toHaveBeenCalledTimes(1)
    expect(await authConfig()).toBe('second')
  })
})
