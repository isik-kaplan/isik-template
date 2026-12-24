import type { ComponentProps } from 'react'

import { look, useTheme } from '@/theme'

import { Text } from 'react-native'

/** Style is forced last so a caller's `style` can't drop the shared look. */
export function Heading(props: ComponentProps<typeof Text>) {
  return <Text accessibilityRole="header" {...props} style={look.heading(useTheme())} />
}
