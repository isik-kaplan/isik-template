import { askFirst } from '@/lib/askFirst'
import i18n from '@/lib/i18n'

import { Alert } from 'react-native'

describe('askFirst', () => {
  it('asks, offers the way out first, and does it only once told to', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {})
    const act = jest.fn()

    askFirst(i18n.t, { title: 'Remove it?', hint: 'It is gone.', yes: 'Remove', act })

    const [title, hint, buttons] = alert.mock.calls[0]
    expect([title, hint]).toEqual(['Remove it?', 'It is gone.'])
    expect(buttons!.map(({ text, style }) => [text, style])).toEqual([
      ['Keep it', 'cancel'],
      ['Remove', 'destructive'],
    ])
    buttons![0].onPress?.()
    expect(act).not.toHaveBeenCalled()
    buttons![1].onPress!()
    expect(act).toHaveBeenCalledTimes(1)
  })
})
