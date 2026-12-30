import { useState } from 'react'

import { deviceTimeZone } from '@/lib/age'
import { ANY_DAY, type Days } from '@/lib/days'
import { useTranslation } from '@/lib/i18n'
import { look, useTheme } from '@/theme'

import { dayIn, monthOf, written } from '@{{ cookiecutter.repo_slug }}/api'

import { Calendar } from './Calendar'
import { Text } from './Text'
import { TextButton } from './TextButton'
import { Pressable, View } from 'react-native'

type ListFiltersProps<Value extends string> = {
  testID: string
  days: Days
  onDays: (days: Days) => void
  /** Which days of a month have something. */
  daysWithSome: (month: string) => Promise<string[]>
  options: { value: Value; label: string; count?: number }[]
  types: Value[]
  onTypes: (types: Value[]) => void
}

/** A listing's two boxes, the days and the types it is narrowed to; what a box has to pick from opens under both. */
export function ListFilters<Value extends string>(props: ListFiltersProps<Value>) {
  const { testID, days, onDays, daysWithSome, options, types, onTypes } = props
  const { from, until } = days
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  const today = dayIn(deviceTimeZone())
  const [open, setOpen] = useState<'first' | 'last' | 'types' | null>(null)
  // Asked for a second date before there is a first.
  const [adding, setAdding] = useState(false)
  const [marked, setMarked] = useState<string[]>([])
  const range = adding || from !== until

  const name = (day: string) =>
    day === today ? t('dayToday') : written(day, i18n.language, { month: 'short', day: 'numeric' })
  const opensOn = (open === 'last' && until) || from || until || today
  // What an answer that fails would mark is only a hint.
  const mark = (month: string) => void daysWithSome(month).then(setMarked, () => undefined)

  function show(which: 'first' | 'last') {
    if (open === which) return setOpen(null)
    setOpen(which)
    mark(monthOf((which === 'last' && until) || from || until || today))
  }

  function pick(day: string) {
    if (!range) {
      onDays({ from: day, until: day })
      setOpen(null)
    } else if (open === 'last') {
      // Either way round: the earlier of the two is the first.
      const [first, last] = [from, day].sort()
      onDays({ from: first, until: last })
      setAdding(false)
      setOpen(null)
    } else {
      onDays({ from: day, until: until < day ? '' : until })
      setOpen('last')
    }
  }

  function toggleLast() {
    if (range) {
      const only = from || until
      setAdding(false)
      setOpen(null)
      onDays({ from: only, until: only })
      return
    }
    setAdding(true)
    if (from) onDays({ from, until: '' })
    show(from ? 'last' : 'first')
  }

  function anyDay() {
    onDays(ANY_DAY)
    setAdding(false)
    setOpen(null)
  }

  const chosen = options.filter(({ value }) => types.includes(value))
  let typesSaid = t('filterTypeAny')
  if (chosen.length === 1) typesSaid = chosen[0].label
  if (chosen.length > 1) typesSaid = t('filterTypeSome', { count: chosen.length })
  let hint = t('dayPickerPickDay')
  if (range) hint = open === 'last' ? t('dayPickerPickLast') : t('dayPickerPickFirst')

  return (
    <View testID={testID} style={look.filters()}>
      <View style={look.filterBoxes()}>
        <View testID={`${testID}-dates`} style={look.filterBox(theme, false)}>
          <Pressable
            testID={`${testID}-first`}
            accessibilityRole="button"
            accessibilityState={% raw %}{{ expanded: open === 'first' }}{% endraw %}
            onPress={() => show('first')}
            style={look.filterPart(theme, open === 'first')}
          >
            <View style={look.calendarIcon(theme)}>
              <View style={look.calendarIconTop(theme)} />
            </View>
            <Text testID={`${testID}-first-day`}>
              {from ? name(from) : t(range ? 'dayPickerFrom' : 'dayPickerAny')}
            </Text>
          </Pressable>
          {range && (
            <Pressable
              testID={`${testID}-last`}
              accessibilityRole="button"
              accessibilityState={% raw %}{{ expanded: open === 'last' }}{% endraw %}
              onPress={() => show('last')}
              style={look.filterPart(theme, open === 'last')}
            >
              <Text testID={`${testID}-last-day`}>{until ? name(until) : t('dayPickerUntil')}</Text>
            </Pressable>
          )}
          <Pressable
            testID={`${testID}-range`}
            accessibilityRole="button"
            accessibilityLabel={t(range ? 'dayPickerOneDay' : 'dayPickerAddLast')}
            onPress={toggleLast}
            style={look.filterEnd(theme)}
          >
            <Text muted>{range ? '\u00d7' : '+'}</Text>
          </Pressable>
        </View>
        <Pressable
          testID={`${testID}-types`}
          accessibilityRole="button"
          accessibilityLabel={`${t('filterType')}: ${typesSaid}`}
          accessibilityState={% raw %}{{ expanded: open === 'types' }}{% endraw %}
          onPress={() => setOpen(open === 'types' ? null : 'types')}
          style={[look.filterBox(theme, open === 'types'), look.filterTypes()]}
        >
          <Text testID={`${testID}-types-chosen`} numberOfLines={1}>
            {typesSaid}
          </Text>
          <Text muted>{'\u25be'}</Text>
        </Pressable>
      </View>
      {(open === 'first' || open === 'last') && (
        <View testID={`${testID}-days`} style={look.filterPanel(theme)}>
          <Calendar
            // Turned back to what it fills in, whenever that changes.
            key={open}
            testID={`${testID}-calendar`}
            from={from}
            until={until}
            opensOn={opensOn}
            marked={marked}
            onMonth={mark}
            onPick={pick}
          />
          <View style={look.filterFoot()}>
            <Text testID={`${testID}-hint`} muted>
              {hint}
            </Text>
            {(from || until) !== '' && (
              <TextButton testID={`${testID}-any-day`} label={t('dayPickerAny')} onPress={anyDay} />
            )}
          </View>
        </View>
      )}
      {open === 'types' && (
        <View testID={`${testID}-options`} style={look.filterPanel(theme)}>
          {options.map(({ value, label, count }) => {
            const on = types.includes(value)
            return (
              <Pressable
                key={value}
                testID={`${testID}-${value}`}
                accessibilityRole="checkbox"
                accessibilityState={% raw %}{{ checked: on }}{% endraw %}
                onPress={() => onTypes(on ? types.filter((each) => each !== value) : [...types, value])}
                style={look.filterOption()}
              >
                <View style={look.tickBox(theme, on)}>
                  {on && <View testID={`${testID}-${value}-tick`} style={look.tick(theme)} />}
                </View>
                <View style={look.filterLabel()}>
                  <Text>{label}</Text>
                </View>
                {count !== undefined && (
                  <Text testID={`${testID}-${value}-count`} muted>
                    {count}
                  </Text>
                )}
              </Pressable>
            )
          })}
          {types.length > 0 && (
            <TextButton testID={`${testID}-any-type`} label={t('filterTypeAny')} onPress={() => onTypes([])} />
          )}
        </View>
      )}
    </View>
  )
}
