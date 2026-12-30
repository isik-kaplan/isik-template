import { Alert } from 'react-native'

/** Whoever is asked says yes from here on; what was asked last is read with `asked`. */
export function sayingYes(): void {
  jest.spyOn(Alert, 'alert').mockImplementation((_title, _hint, buttons) => buttons!.at(-1)!.onPress!())
}

/** The last question: its title, its hint and what the button that does it says. */
export function asked() {
  const [title, hint, buttons] = jest.mocked(Alert.alert).mock.lastCall!
  return [title, hint, buttons!.at(-1)!.text]
}
