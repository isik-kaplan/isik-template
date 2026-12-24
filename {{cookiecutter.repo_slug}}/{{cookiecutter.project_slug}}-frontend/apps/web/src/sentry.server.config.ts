import { serverSentryOptions } from '@/lib/sentry'
import { startSentry } from '@/lib/startSentry'

startSentry(serverSentryOptions())
