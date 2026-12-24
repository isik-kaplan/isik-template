import { useEffect } from 'react'

import { look, useTheme } from '@/theme'

import { AccessibilityInfo, Platform, Text, type TextProps } from 'react-native'

/** An error, read out as it appears. Style is forced last so a caller's `style` can't drop the shared look. */
export function ErrorText(props: TextProps) {
  const { children } = props
  useEffect(() => {
    // iOS has no live regions, so it is told; queued, or the reading of the pressed button would drop it.
    if (Platform.OS === 'ios' && typeof children === 'string')
      AccessibilityInfo.announceForAccessibilityWithOptions(children, { queue: true })
  }, [children])
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="assertive" {...props} style={look.error(useTheme())} />
  )
}
