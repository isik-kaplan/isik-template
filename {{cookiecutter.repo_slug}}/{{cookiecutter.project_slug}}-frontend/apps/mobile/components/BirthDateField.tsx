import { useState } from 'react'

import { type DatePart, birthDateOf, datePartOrder } from '@/lib/age'
import { useTranslation } from '@/lib/i18n'
import { look } from '@/theme'

import { Text } from './Text'
import { TextField } from './TextField'
import { View } from 'react-native'

/** Three fields rather than a wheel: a birth date is typed faster than it is spun to, a screen reader names each,
 *  and none starts at a date of its own. */
export function BirthDateField({ onChange }: { onChange: (birthDate: string) => void }) {
  const { t, i18n } = useTranslation()
  const [parts, setParts] = useState<Record<DatePart, string>>({ day: '', month: '', year: '' })
  const labels: Record<DatePart, string> = {
    day: t('birthDateDay'),
    month: t('birthDateMonth'),
    year: t('birthDateYear'),
  }

  function change(part: DatePart, value: string) {
    const next = { ...parts, [part]: value.trim() }
    setParts(next)
    onChange(birthDateOf(next))
  }

  return (
    <View testID="birth-date">
      <Text>{t('birthDateLegend')}</Text>
      <Text muted>{t('birthDateHint')}</Text>
      <View style={look.dateParts()}>
        {datePartOrder(i18n.language).map((part) => (
          <View key={part} style={look.datePart()}>
            <Text>{labels[part]}</Text>
            <TextField
              testID={`birth-${part}-input`}
              accessibilityLabel={t('birthDatePart', { part: labels[part] })}
              keyboardType="number-pad"
              maxLength={part === 'year' ? 4 : 2}
              value={parts[part]}
              onChangeText={(value) => change(part, value)}
            />
          </View>
        ))}
      </View>
    </View>
  )
}
