import { type ReactNode, useEffect } from 'react'

import { settleProving, useProving } from '@/lib/proving'

import { Prove } from './Prove'
import { BackHandler, StyleSheet, View } from 'react-native'

/** The app, or in its place the prove screen while an act waits for one. What is behind stays mounted, out of sight and
 *  out of a screen reader's reach, so the act goes on where it was asked for with everything typed. */
export function ProveGate({ children }: { children: ReactNode }) {
  const proving = useProving()

  useEffect(() => {
    if (!proving) return
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      settleProving(false)
      return true
    })
    return () => back.remove()
  }, [proving])

  return (
    <>
      <View testID="app-behind-proving" style={proving ? styles.away : styles.app}>
        {children}
      </View>
      {proving && <Prove />}
    </>
  )
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  away: { display: 'none' },
})
