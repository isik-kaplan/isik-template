import { caster, config, string } from '@isikk/core/node'

export const TLS_TERMINATIONS = ['external', 'self'] as const

// Throws on anything else, so a mistyped value fails the first server fetch rather than reaching the wrong port.
export const tlsTermination = caster((value: string): (typeof TLS_TERMINATIONS)[number] => {
  if (!(TLS_TERMINATIONS as readonly string[]).includes(value)) {
    throw new Error(`TLS__TERMINATION is ${JSON.stringify(value)}; it is one of ${TLS_TERMINATIONS.join(', ')}`)
  }
  return value as (typeof TLS_TERMINATIONS)[number]
})

const read = () =>
  config(
    {
      // The backend's rate, passed through by compose, so both halves of a trace are sampled or neither is.
      SENTRY: { DSN: string({ missingDefault: '' }), TRACES_SAMPLE_RATE: string({ missingDefault: '0' }) },
      // Shared with nginx to trust lib/visitor.ts's header; unset, every server fetch counts as the frontend's.
      FRONTEND_KEY: string({ missingDefault: '' }),
      // Who terminates TLS, as nginx's own TLS__TERMINATION: docker-compose.self-tls.yml sets both. Unset is a load
      // balancer's, where nginx listens on plain http alone - see lib/requestOrigin.ts's fetchOrigin.
      TLS: { TERMINATION: tlsTermination({ missingDefault: 'external' }) },
      // What the mobile app's stores sign it with, so iOS and Android trust it to open this site's emailed links.
      // Each unset serves no file for its platform, and those links open the website.
      APP_LINKS: { APPLE_TEAM_ID: string({ missingDefault: '' }), ANDROID_CERT_SHA256: string({ missingDefault: '' }) },
    },
    // A prefix apart from public.ts's, so a server secret can't be read through the public accessor.
    { prefix: '{{ cookiecutter.config_prefix }}_SERVER' }
  )

let resolved: ReturnType<typeof read> | undefined

// Read on first use, not at import: `next build` evaluates every server module with none of a
// deployment's environment present, so a required value read at module scope fails the build.
export const serverConfig = () => (resolved ??= read())
