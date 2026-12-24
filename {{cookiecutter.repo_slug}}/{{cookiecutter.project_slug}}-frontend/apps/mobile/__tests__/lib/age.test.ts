import {
  NOTE_LASTS_MS,
  birthDateOf,
  birthDateRefusal,
  datePartOrder,
  deviceTimeZone,
  noteTurnedAway,
  spelledOut,
  wasTurnedAway,
} from '@/lib/age'

const mockKept = new Map<string, string>()
let mockLocked = false
const mockGuard = async <T>(then: () => T): Promise<T> => {
  if (mockLocked) throw new Error('locked')
  return then()
}
jest.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) => mockGuard(() => mockKept.get(key) ?? null),
  setItemAsync: (key: string, value: string) => mockGuard(() => void mockKept.set(key, value)),
  deleteItemAsync: (key: string) => mockGuard(() => void mockKept.delete(key)),
}))

describe('the note that somebody was turned away', () => {
  const NOON = Date.parse('2027-03-01T12:00:00Z')

  beforeEach(() => {
    mockKept.clear()
    mockLocked = false
    jest.spyOn(Date, 'now').mockReturnValue(NOON)
  })

  afterEach(() => jest.restoreAllMocks())

  it('is not there until somebody was', async () => {
    expect(await wasTurnedAway()).toBe(false)
  })

  it('holds the time alone, for a day, and then goes', async () => {
    await noteTurnedAway()
    expect([...mockKept]).toEqual([['too_young', String(NOON)]])
    expect(NOTE_LASTS_MS).toBe(86_400_000)

    jest.mocked(Date.now).mockReturnValue(NOON + NOTE_LASTS_MS - 1)
    expect(await wasTurnedAway()).toBe(true)
    jest.mocked(Date.now).mockReturnValue(NOON + NOTE_LASTS_MS)
    expect(await wasTurnedAway()).toBe(false)
    expect(mockKept.size).toBe(0)
  })

  it('stands aside while the keychain is locked', async () => {
    mockLocked = true
    await noteTurnedAway()
    expect(await wasTurnedAway()).toBe(false)
  })
})

it.each([
  [{ errors: [{ code: 'too_young', param: 'birth_date', message: '' }] }, 'too_young'],
  [
    {
      errors: [
        { code: 'taken', param: 'email', message: '' },
        { code: 'required', param: 'birth_date', message: '' },
      ],
    },
    'asked',
  ],
  [{ errors: [{ code: 'too_young', param: 'email', message: '' }] }, null],
  [{ errors: [] }, null],
  [undefined, null],
])('reads the refusal %o as %s', (error, expected) => {
  expect(birthDateRefusal(error)).toBe(expected)
})

it.each([
  ['en', ['month', 'day', 'year']],
  ['de', ['day', 'month', 'year']],
  ['ja', ['year', 'month', 'day']],
])('orders the parts as %s writes them', (language, expected) => {
  expect(datePartOrder(language)).toEqual(expected)
})

it.each([
  [{ day: '3', month: '7', year: '2001' }, '2001-07-03'],
  [{ day: '13', month: '11', year: '2001' }, '2001-11-13'],
  [{ day: '', month: '7', year: '2001' }, ''],
  [{ day: '3', month: '', year: '2001' }, ''],
  [{ day: '3', month: '7', year: '' }, ''],
])('writes %o as "%s"', (parts, expected) => {
  expect(birthDateOf(parts)).toBe(expected)
})

it.each([
  ['2001-07-03', 'en', 'July 3, 2001'],
  ['2001-07-03', 'de', '3. Juli 2001'],
  ['2001-02-30', 'en', '2001-02-30'],
  ['2001-13-01', 'en', '2001-13-01'],
  ['', 'en', ''],
])('shows %s in %s as %s', (birthDate, language, expected) => {
  expect(spelledOut(birthDate, language)).toBe(expected)
})

it("names this phone's own time zone", () => {
  expect(deviceTimeZone()).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone)
  expect(deviceTimeZone()).not.toBe('')
})
