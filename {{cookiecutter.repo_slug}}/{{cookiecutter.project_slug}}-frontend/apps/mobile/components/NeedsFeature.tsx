import { type ReactNode, useCallback, useState } from 'react'

import { getApi } from '@/lib/api'
import { useTranslation } from '@/lib/i18n'

import { Button } from './Button'
import { ErrorText } from './ErrorText'
import { Paywall } from './Paywall'
import { useFocusEffect } from 'expo-router'

/** Its children for whoever holds `feature`, else the paywall. What a screen shows, never what the API allows: the
 * backend checks the same feature itself. Asked again each time the screen is come back to, as from buying it. */
export function NeedsFeature({
  feature,
  paywall = <Paywall />,
  children,
}: {
  feature: string
  paywall?: ReactNode
  children: ReactNode
}) {
  const { t } = useTranslation()
  // Undefined while it is asked, null when the answer never came.
  const [held, setHeld] = useState<boolean | null>()

  const ask = useCallback(async () => {
    const { data } = await getApi().features()
    if (data) setHeld(data.some((each) => each.name === feature && each.held))
    // Held already, an answer that never came takes nothing away.
    else setHeld((before) => before ?? null)
  }, [feature])

  useFocusEffect(
    useCallback(() => {
      void ask()
    }, [ask])
  )

  if (held === undefined) return null
  if (held) return children
  if (held === false) return paywall
  // Not the paywall: somebody who paid and is offline would be asked to pay again.
  return (
    <>
      <ErrorText testID="needs-feature-unknown">{t('needsFeatureUnknown')}</ErrorText>
      <Button
        testID="needs-feature-retry"
        labelTestID="needs-feature-retry-label"
        onPress={ask}
        label={t('needsFeatureRetry')}
      />
    </>
  )
}
