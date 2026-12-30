import { type ReactNode, useState } from 'react'

import { useTranslation } from '@/lib/i18n'
import { useDayNames } from '@/lib/useDayNames'
import { look, useTheme } from '@/theme'

import { Text } from './Text'
import { Text as NativeText, Pressable, View } from 'react-native'

export type FeedRow = {
  id: string
  at: string
  title: string
  /** Stands on top with the other new ones, whatever its day, until the list is left. */
  isNew?: boolean
  /** What there is to say under the title once the row is open. */
  more?: ReactNode
  /** Shown whether it is open or not. */
  note?: ReactNode
  onPress?: () => void
}

type FeedProps = {
  testID: string
  rows: FeedRow[]
  /** Every day open, for a list narrowed to what somebody looks for. */
  open: boolean
  /** There are older ones, so the last day may have more than is here. */
  older: boolean
}

type Section = { key: string; label: string; rows: FeedRow[]; whole: boolean }

/** What happened, newest first: what is new or else the newest day in full, the day after it a line each, and every
 *  earlier day folded to one line. */
export function Feed({ testID, rows, open, older }: FeedProps) {
  const { t, i18n } = useTranslation()
  const theme = useTheme()
  const { dayOf, named } = useDayNames()
  // Only what was pressed; the rest is as its place says.
  const [turned, setTurned] = useState<Record<string, boolean>>({})
  const time = new Intl.DateTimeFormat(i18n.language, { timeStyle: 'short' })
  const turn = (key: string, to: boolean) => setTurned((had) => ({ ...had, [key]: to }))

  // One read here stays where it is rather than moving away under the finger.
  const [stay, setStay] = useState<string[]>([])
  const arrived = rows.filter(({ id, isNew }) => isNew && !stay.includes(id)).map(({ id }) => id)
  if (arrived.length > 0) setStay([...stay, ...arrived])

  const fresh = open ? [] : rows.filter(({ id }) => stay.includes(id))
  const days = new Map<string, FeedRow[]>()
  for (const row of rows.filter((each) => !fresh.includes(each))) {
    const day = dayOf(row.at)
    days.set(day, [...(days.get(day) ?? []), row])
  }
  const sections: Section[] = [...days].map(([key, rows], index) => ({
    key,
    label: named(key),
    rows,
    whole: !(older && index === days.size - 1),
  }))
  if (fresh.length > 0) sections.unshift({ key: 'new', label: t('feedNew'), rows: fresh, whole: true })

  const drawn = (row: FeedRow, inFull: boolean) => {
    const full = inFull || turned[row.id] === true
    return (
      <View key={row.id} testID={`${testID}-${row.id}`} style={look.feedRow(full)}>
        <Pressable
          testID={`${testID}-press-${row.id}`}
          accessibilityRole="button"
          accessibilityState={% raw %}{{ expanded: full }}{% endraw %}
          onPress={() => {
            row.onPress?.()
            turn(row.id, !full)
          }}
          style={look.feedHead()}
        >
          <View style={look.filterLabel()}>
            <NativeText
              testID={`${testID}-title-${row.id}`}
              numberOfLines={full ? undefined : 1}
              style={look.feedTitle(theme, full, row.isNew === true)}
            >
              {row.title}
            </NativeText>
          </View>
          <Text testID={`${testID}-time-${row.id}`} muted>
            {time.format(new Date(row.at))}
          </Text>
        </Pressable>
        {full && row.more}
        {row.note}
      </View>
    )
  }

  return (
    <View testID={testID} style={look.feed()}>
      {sections.map(({ key, label, rows, whole }, index) => {
        const shown = open || index === 0 || (turned[key] ?? index === 1)
        const rest = rows.length - 1
        return (
          <View key={key} testID={`${testID}-section-${key}`} style={look.feedSection()}>
            <Pressable
              testID={`${testID}-day-${key}`}
              accessibilityRole="header"
              accessibilityState={% raw %}{{ expanded: shown }}{% endraw %}
              disabled={open || index === 0}
              onPress={() => turn(key, !shown)}
              style={look.feedDay()}
            >
              <Text testID={`${testID}-label-${key}`} muted>
                {label}
              </Text>
              <View style={look.feedLine(theme)} />
              {whole && (
                <Text testID={`${testID}-count-${key}`} muted>
                  {rows.length}
                </Text>
              )}
            </Pressable>
            {shown && rows.map((row) => drawn(row, !open && index === 0))}
            {!shown && (
              <Pressable
                testID={`${testID}-unfold-${key}`}
                accessibilityRole="button"
                onPress={() => turn(key, true)}
                style={look.feedHead()}
              >
                <View style={look.filterLabel()}>
                  <Text testID={`${testID}-folded-${key}`} muted numberOfLines={1}>
                    {whole && rest > 0 ? t('feedAndMore', { title: rows[0].title, count: rest }) : rows[0].title}
                  </Text>
                </View>
                <Text muted>{'\u203a'}</Text>
              </Pressable>
            )}
          </View>
        )
      })}
    </View>
  )
}
