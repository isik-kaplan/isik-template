'use client'

import { useEffect } from 'react'

import { authOrigin } from '@/lib/authOrigin'
import { globalApi } from '@/lib/monkeypatches'

import { AuthApi } from '@{{ cookiecutter.repo_slug }}/auth-api'

export default function MonkeyPatches() {
  useEffect(() => {
    globalApi(window)
    // Primes the CSRF cookie at load, so the console client is ready before its first call. A plain client: a dead
    // session's cookie is cleared all the same, and a page anyone may see is no reason to send them to sign in.
    void new AuthApi(authOrigin()).session()
  }, [])

  return null
}
