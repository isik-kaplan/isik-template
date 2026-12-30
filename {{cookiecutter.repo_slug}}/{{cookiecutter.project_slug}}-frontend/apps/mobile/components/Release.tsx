import type { ReactNode } from 'react'

import { look, useTheme } from '@/theme'

import { Text } from './Text'
import type { ReleaseNotes } from '@isikk/core/changelog'
import { Text as NativeText, View } from 'react-native'

type ReleaseProps = {
  release: ReleaseNotes
  day: string
  /** Fills its square on the line. */
  marked: boolean
  children?: ReactNode
}

/** One release on the line through them all: its version, day and notes. */
export function Release({ release, day, marked, children }: ReleaseProps) {
  const theme = useTheme()
  const testID = `release-${release.version}`
  return (
    <View testID={testID} style={look.release()}>
      <View style={look.releaseLine()}>
        <View testID={`${testID}-mark`} style={look.releaseMark(theme, marked)} />
        <View style={look.releaseRail(theme)} />
      </View>
      <View style={look.releaseBody()}>
        <View style={look.releaseHead()}>
          <NativeText accessibilityRole="header" style={look.version(theme)}>
            {release.version}
          </NativeText>
          <Text muted>{day}</Text>
          {children}
        </View>
        {release.notes.map((note) => (
          <Text key={note}>{note}</Text>
        ))}
      </View>
    </View>
  )
}
