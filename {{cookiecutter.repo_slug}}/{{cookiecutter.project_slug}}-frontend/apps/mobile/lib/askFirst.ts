import type { TFunction } from 'i18next'
import { Alert } from 'react-native'

type Question = {
  title: string
  hint: string
  /** What the button that does it says. */
  yes: string
  act: () => unknown
}

/** Asks before something that can't simply be taken back is done. */
export function askFirst(t: TFunction, { title, hint, yes, act }: Question): void {
  Alert.alert(title, hint, [
    { text: t('askKeep'), style: 'cancel' },
    { text: yes, style: 'destructive', onPress: () => void act() },
  ])
}
