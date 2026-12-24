import { type AnalyticsTool, CONFIG } from '@/config/public'

export type Analytics = { tool: Exclude<AnalyticsTool, 'none'>; site: string; host: string }

const HOSTS: Record<Analytics['tool'], string> = {
  plausible: 'https://plausible.io',
  umami: 'https://gateway.umami.is',
  google: 'https://www.googletagmanager.com',
}

/** Who counts page views here, or null: none chosen, or no site to count them for. */
export function analytics(): Analytics | null {
  const { TOOL, SITE, HOST } = CONFIG.ANALYTICS
  if (TOOL === 'none' || !SITE) return null
  // Google's is Google's alone; the other two may be self-hosted.
  const host = (TOOL !== 'google' && HOST) || HOSTS[TOOL]
  return { tool: TOOL, site: SITE, host: host.replace(/\/+$/, '') }
}
