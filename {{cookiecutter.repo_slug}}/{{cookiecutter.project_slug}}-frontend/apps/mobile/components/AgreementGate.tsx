import type { ReactNode } from 'react'

import { useAgreements } from '@/lib/useAgreements'

import { AgreementQuestion } from './AgreementQuestion'
import { StyleSheet, View } from 'react-native'

/** The app, or in its place the legal documents to agree to first. What is behind stays mounted, out of sight and out
 *  of a screen reader's reach, so agreeing opens the screen they were going to. */
export function AgreementGate({ children }: { children: ReactNode }) {
  const { asking, owed, error, sending, agree } = useAgreements()
  return (
    <>
      <View testID="signed-in-app" style={asking ? styles.away : styles.app}>
        {children}
      </View>
      {asking && <AgreementQuestion owed={owed} error={error} sending={sending} onAgree={agree} />}
    </>
  )
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  away: { display: 'none' },
})
