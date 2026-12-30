import { useEffect, useState } from 'react'

import { authConfig } from '@/lib/authConfig'

/** Whether a texted code reaches no phone, only the backend's log: in development, without a provider. */
export function useTextsToLog(): boolean {
  const [toLog, setToLog] = useState(false)

  useEffect(() => {
    // An unreachable backend comes back as a 503 (lib/session's answered), never as a rejection.
    authConfig().then(({ data }) => setToLog(data?.data.account.texts_go_to_log ?? false))
  }, [])

  return toLog
}
