import { useTranslation } from '@/lib/i18n'
import { look } from '@/theme'

import { Text } from './Text'
import { TextButton } from './TextButton'
import { View } from 'react-native'

type NarrowedProps = {
  testID: string
  /** How many there are, once that is known. */
  found?: number
  onAll: () => void
}

/** Over a list narrowed to something: how much there is of it, and the way back to all. */
export function Narrowed({ testID, found, onAll }: NarrowedProps) {
  const { t } = useTranslation()
  return (
    <View testID={testID} style={look.filterFoot()}>
      <Text testID={`${testID}-found`} muted>
        {found === undefined ? '' : t('listFound', { count: found })}
      </Text>
      <TextButton testID={`${testID}-all`} label={t('listShowAll')} onPress={onAll} />
    </View>
  )
}
