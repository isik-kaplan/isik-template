import { useState } from 'react'

import { useTranslation } from '@/lib/i18n'

import { TextButton } from './TextButton'
import { StyleSheet, View } from 'react-native'

type TypeFilterProps<Value extends string> = {
  testID: string
  options: { value: Value; label: string }[]
  value: Value[]
  onChange: (value: Value[]) => void
}

/** Narrows a list to some types: closed, it names those chosen; open, each is turned on or off. */
export function TypeFilter<Value extends string>({ testID, options, value, onChange }: TypeFilterProps<Value>) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const chosen = options.filter((option) => value.includes(option.value))
  const named = chosen.length > 0 ? chosen.map(({ label }) => label).join(', ') : t('filterTypeAny')
  return (
    <View testID={testID} style={styles.types}>
      <TextButton testID={`${testID}-open`} label={`${t('filterType')}: ${named}`} onPress={() => setOpen(!open)} />
      {open &&
        options.map((option) => (
          <TextButton
            key={option.value}
            testID={`${testID}-${option.value}`}
            label={option.label}
            selected={value.includes(option.value)}
            onPress={() =>
              onChange(
                value.includes(option.value) ? value.filter((each) => each !== option.value) : [...value, option.value]
              )
            }
          />
        ))}
    </View>
  )
}

const styles = StyleSheet.create({
  types: { gap: 8 },
})
