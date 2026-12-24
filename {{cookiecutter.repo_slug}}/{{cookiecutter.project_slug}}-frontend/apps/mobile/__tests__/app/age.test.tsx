import Age from '@/app/age'
import ConfirmAge from '@/app/confirm-age'
import TooYoung from '@/app/too-young'

import { fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { Linking } from 'react-native'

const mockAnswerAge = jest.fn()
jest.mock('@/lib/api', () => ({ getApi: () => ({ answerAge: (...args: unknown[]) => mockAnswerAge(...args) }) }))
const mockLeave = jest.fn()
jest.mock('@/lib/ageGate', () => ({ leaveThisPhone: async () => mockLeave() }))
const mockNote = jest.fn()
jest.mock('@/lib/age', () => ({
  ...jest.requireActual('@/lib/age'),
  deviceTimeZone: () => 'UTC',
  noteTurnedAway: async () => mockNote(),
}))
const mockReplace = jest.fn()
const mockBack = jest.fn()
const mockCanGoBack = jest.fn()
let mockParams = {}
jest.mock('expo-router', () => ({
  router: {
    replace: (...args: unknown[]) => mockReplace(...args),
    back: () => mockBack(),
    canGoBack: () => mockCanGoBack(),
  },
  useLocalSearchParams: () => mockParams,
}))

const answered = (status: number, data?: object) => ({ data, response: new Response(null, { status }) })

async function enter(year = '1985') {
  await fireEvent.changeText(screen.getByTestId('birth-day-input'), '12')
  await fireEvent.changeText(screen.getByTestId('birth-month-input'), '3')
  await fireEvent.changeText(screen.getByTestId('birth-year-input'), year)
  await fireEvent.press(screen.getByTestId('age-continue'))
}

beforeEach(() => {
  jest.clearAllMocks()
  mockParams = {}
})

describe('Age', () => {
  it('says what being too young means here before asking', async () => {
    await render(<Age />)

    expect(screen.getByTestId('age-heading').props.children).toBe('Your date of birth')
    expect(screen.getByTestId('age-body').props.children).toBe(
      "We need your date of birth before you go on. If you're too young for an account here, this account and everything in it will be deleted."
    )
    expect(screen.getByText('Continue')).toBeTruthy()
    expect(screen.queryByTestId('age-error')).toBeNull()
  })

  it('shows the date back before anything is sent, and starts over to change it', async () => {
    await render(<Age />)
    await enter()

    expect(screen.getByTestId('age-heading').props.children).toBe('Your date of birth')
    expect(screen.getByTestId('age-typed').props.children).toBe(
      'You entered March 12, 1985. Is that your date of birth?'
    )
    expect(screen.getByText("Yes, that's right")).toBeTruthy()
    await fireEvent.press(screen.getByText('No, change it'))
    expect(mockAnswerAge).not.toHaveBeenCalled()
    await fireEvent.press(screen.getByTestId('age-continue'))
    expect(screen.getByTestId('age-error').props.children).toBe('Enter your date of birth.')
    await enter()
    expect(screen.getByTestId('age-typed')).toBeTruthy()
  })

  it('asks for a date when none was typed', async () => {
    await render(<Age />)
    await fireEvent.press(screen.getByTestId('age-continue'))

    expect(screen.getByTestId('age-error').props.children).toBe('Enter your date of birth.')
    expect(screen.queryByTestId('age-typed')).toBeNull()
  })

  it('goes on once they are old enough, and is pressed once', async () => {
    let answer: (value: unknown) => void = () => undefined
    mockAnswerAge.mockReturnValue(new Promise((resolve) => (answer = resolve)))
    await render(<Age />)
    await enter()
    const pressed = fireEvent.press(screen.getByTestId('age-yes'))
    await waitFor(() => expect(mockAnswerAge).toHaveBeenCalledTimes(1))
    await fireEvent.press(screen.getByTestId('age-yes'))
    await fireEvent.press(screen.getByTestId('age-no'))
    expect(screen.getByTestId('age-typed')).toBeTruthy()
    answer(answered(200, { account_kept: true }))
    await pressed

    await waitFor(() => expect(mockReplace.mock.calls).toEqual([['/(authenticated)/home']]))
    expect(mockAnswerAge.mock.calls).toEqual([[{ birth_date: '1985-03-12', time_zone: 'UTC' }]])
    expect(mockLeave).not.toHaveBeenCalled()
  })

  it('leaves this phone when they are too young', async () => {
    mockAnswerAge.mockResolvedValue(answered(200, { account_kept: false }))
    await render(<Age />)
    await enter('2020')
    await fireEvent.press(screen.getByTestId('age-yes'))

    await waitFor(() => expect(mockReplace.mock.calls).toEqual([['/too-young']]))
    expect([mockNote, mockLeave].map((each) => each.mock.calls.length)).toEqual([1, 1])
  })

  it.each([
    [400, "That isn't a date of birth. Check the day, the month and the year."],
    [503, "We couldn't check that. Try again."],
  ])('asks again from empty fields on a %s', async (status, message) => {
    mockAnswerAge.mockResolvedValue(answered(status))
    await render(<Age />)
    await enter()
    await fireEvent.press(screen.getByTestId('age-yes'))

    await waitFor(() => expect(screen.getByTestId('age-error').props.children).toBe(message))
    await fireEvent.press(screen.getByTestId('age-continue'))
    expect(screen.getByTestId('age-error').props.children).toBe('Enter your date of birth.')
    await enter()
    expect(screen.queryByTestId('age-error')).toBeNull()
    await fireEvent.press(screen.getByTestId('age-yes'))
    await waitFor(() => expect(mockAnswerAge).toHaveBeenCalledTimes(2))
  })

  it('lets them sign out instead', async () => {
    await render(<Age />)
    await fireEvent.press(screen.getByText('Log out'))

    await waitFor(() => expect(mockReplace.mock.calls).toEqual([['/login']]))
    expect(mockLeave).toHaveBeenCalledTimes(1)
  })
})

describe('TooYoung', () => {
  it('says it kindly, with no way on', async () => {
    await render(<TooYoung />)

    expect(screen.getByTestId('too-young-heading').props.children).toBe("You can't have an account yet")
    expect(screen.getByTestId('too-young-body').props.children).toBe(
      "Thanks for telling us about your age. You need to be a little older to use this app. You haven't done anything wrong."
    )
    expect(screen.getByTestId('too-young-deleted').props.children).toBe("We haven't kept what you entered.")
    expect(screen.queryByRole('button')).toBeNull()
  })

  it("says it was a parent's doing when it was", async () => {
    mockParams = { why: 'withdrawn' }
    await render(<TooYoung />)

    expect(screen.getByTestId('permission-withdrawn-heading').props.children).toBe(
      'Your parent took back their permission'
    )
    expect(screen.getByTestId('permission-withdrawn-body').props.children).toBe(
      "This app needs a parent's permission, so we've signed you out on this phone. Ask them about it."
    )
    expect(screen.queryByTestId('too-young')).toBeNull()
  })
})

describe('ConfirmAge', () => {
  it('sends them to Google Play', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined)
    await render(<ConfirmAge />)

    expect(screen.getByTestId('confirm-age-heading').props.children).toBe('Confirm your age first')
    expect(screen.getByTestId('confirm-age-body').props.children).toBe(
      "Where you live, Google Play has to confirm your age before you can use this app. Google does that, and only tells us whether you're old enough."
    )
    await fireEvent.press(screen.getByText('Open Google Play'))
    expect(open.mock.calls).toEqual([['https://play.google.com/store']])
  })

  it.each([
    [true, 1, []],
    [false, 0, [['/']]],
  ])('asks again on the way back, with a screen to go back to: %s', async (canGoBack, backs, replaced) => {
    mockCanGoBack.mockReturnValue(canGoBack)
    await render(<ConfirmAge />)
    await fireEvent.press(screen.getByText("I've confirmed it"))

    expect(mockBack).toHaveBeenCalledTimes(backs)
    expect(mockReplace.mock.calls).toEqual(replaced)
  })
})
