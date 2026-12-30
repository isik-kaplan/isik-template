import { useState } from 'react'

import { deviceTimeZone } from '@/lib/age'
import { useTranslation } from '@/lib/i18n'
import { look, useTheme } from '@/theme'

import { dayIn, daysOf, monthAfter, monthOf, weekdays, written } from '@{{ cookiecutter.repo_slug }}/api'

import { Text } from './Text'
import { Text as NativeText, Pressable, View } from 'react-native'

type CalendarProps = {
  testID: string
  /** What is picked already: the same day twice is that day alone. */
  from: string
  until: string
  opensOn: string
  /** Days with something on them. */
  marked: string[]
  /** Told of each month turned to. */
  onMonth: (month: string) => void
  onPick: (day: string) => void
}

/** A month of days up to today, to pick one from. */
export function Calendar({ testID, from, until, opensOn, marked, onMonth, onPick }: CalendarProps) {
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  const today = dayIn(deviceTimeZone())
  const [month, setMonth] = useState(monthOf(opensOn))
  const { days, before } = daysOf(month)

  const turn = (by: number) => {
    const to = monthAfter(month, by)
    setMonth(to)
    onMonth(to)
  }
  const arrow = (id: string, by: number, sign: string, label: string, disabled: boolean) => (
    <Pressable
      testID={`${testID}-${id}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => turn(by)}
      style={look.calendarTurn(disabled)}
    >
      <Text>{sign}</Text>
    </Pressable>
  )

  return (
    <View testID={testID}>
      <View style={look.calendarHead()}>
        {arrow('previous', -1, '\u2190', t('calendarPreviousMonth'), false)}
        <Text testID={`${testID}-month`} accessibilityLiveRegion="polite">
          {written(`${month}-01`, i18n.language, { month: 'long', year: 'numeric' })}
        </Text>
        {arrow('next', 1, '\u2192', t('calendarNextMonth'), month >= monthOf(today))}
      </View>
      <View style={look.calendarDays()}>
        {weekdays(i18n.language).map((name) => (
          <NativeText key={name} style={look.calendarWeekday(theme)}>
            {name}
          </NativeText>
        ))}
        {Array.from({ length: before }, (_, index) => (
          <View key={index} testID={`${testID}-blank`} style={look.calendarDay()} />
        ))}
        {days.map((day, index) => {
          const edge = day === from || day === until
          const inside = from !== '' && day > from && day < until
          const has = marked.includes(day)
          const name = written(day, i18n.language, { dateStyle: 'long' })
          return (
            <Pressable
              key={day}
              testID={`${testID}-${day}`}
              accessibilityRole="button"
              accessibilityLabel={has ? t('calendarDayHasSome', { day: name }) : name}
              accessibilityState={% raw %}{{ selected: edge }}{% endraw %}
              disabled={day > today}
              onPress={() => onPick(day)}
              style={[
                look.calendarDay(),
                look.calendarDayIn(theme, { edge, inside, today: day === today, off: day > today }),
              ]}
            >
              <NativeText style={look.calendarNumber(theme, edge)}>{index + 1}</NativeText>
              <View testID={has ? `${testID}-${day}-has` : undefined} style={look.calendarDot(theme, has, edge)} />
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
