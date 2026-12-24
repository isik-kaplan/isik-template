import { useState } from 'react'

import { getApi } from '@/lib/api'
import { refusalMessage } from '@/lib/applications'
import { useTranslation } from '@/lib/i18n'
import { describedScopes } from '@/lib/scopes'
import { tooManyRequestsMessage } from '@/lib/tooManyRequests'

import type { ApiType } from '@{{ cookiecutter.repo_slug }}/api'

import { useIdempotencyKey } from '@isikk/core/hooks'

type Device = ApiType<'DeviceAuthorization'>

/** Finding the device that shows a code, and letting it in or turning it away; either way the code is spent. */
export function useDeviceAnswer() {
  const { t } = useTranslation()
  const [typed, setTyped] = useState('')
  const [device, setDevice] = useState<Device | undefined>()
  const [described, setDescribed] = useState<Record<string, string>>({})
  const [answered, setAnswered] = useState<'allowed' | 'denied' | undefined>()
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  // Keyed by the answer, so a retry after a lost one is recognised as the same.
  const answering = useIdempotencyKey()
  // As grouped or dashed as they like: a code is letters, and nothing else may reach the address.
  const code = typed.replace(/[^a-z0-9]/gi, '')

  async function find() {
    setBusy(true)
    setError(undefined)
    const api = getApi()
    const [found, scopes] = await Promise.all([api.deviceAuthorization(code), api.delegatableScopes()])
    setBusy(false)
    setDescribed(describedScopes(scopes.data))
    setDevice(found.data)
    if (!found.data)
      setError(tooManyRequestsMessage(t, found.response) ?? refusalMessage(found.error, t('deviceFindError')))
  }

  async function answer(userCode: string, how: 'allowed' | 'denied') {
    setBusy(true)
    setError(undefined)
    const api = getApi()
    const key = answering.keyFor({ userCode, how })
    const { error: refusal, response } = await (how === 'allowed'
      ? api.approveDevice(userCode, key)
      : api.denyDevice(userCode, key))
    setBusy(false)
    if (response.ok) setAnswered(how)
    else setError(tooManyRequestsMessage(t, response) ?? refusalMessage(refusal, t('deviceAnswerError')))
  }

  return {
    typed,
    type: setTyped,
    ready: code !== '',
    /** What the code is for; undefined until one is found. */
    device,
    described,
    answered,
    error,
    busy,
    find,
    answer,
  }
}
