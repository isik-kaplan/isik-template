import { CONFIG } from '@/config/public'
import { serverConfig } from '@/config/server'

import { isLocalDevHost } from './isLocalDevHost'
import { getRequestOrigin } from '@isikk/core/next/request'

/** This deployment's origin as a request reached it, on the bare domain or admin.; any other host falls back to
 *  the bare domain, so a request cannot point server-side fetches elsewhere. */
export function requestOrigin(requestHeaders: Headers): string {
  // Of a hostname's characters, only '.' needs escaping.
  const domain = new RegExp(`^(admin\\.)?${CONFIG.DOMAIN.replaceAll('.', '\\.')}(:\\d+)?$`, 'i')
  return getRequestOrigin(requestHeaders, { isLocalDevHost, allowedHosts: [domain], fallbackHost: CONFIG.DOMAIN })
}

/** Where this server's own fetches reach the deployment: the request's origin without the port a browser came in
 *  on, which is the host's and not nginx's inside the network. Links keep requestOrigin(), port and all.
 *
 *  Behind a load balancer the visitor's https ends at the balancer, outside this network, and nginx listens on plain
 *  http alone - so these fetches go over http, and lib/visitor.ts's X-Forwarded-Proto tells the backend the visitor's
 *  scheme. When nginx terminates TLS itself its port 80 only redirects, so they keep the visitor's https. */
export function fetchOrigin(requestHeaders: Headers): string {
  const url = new URL(requestOrigin(requestHeaders))
  url.port = ''
  if (serverConfig().TLS.TERMINATION === 'external') url.protocol = 'http:'
  return url.origin
}
