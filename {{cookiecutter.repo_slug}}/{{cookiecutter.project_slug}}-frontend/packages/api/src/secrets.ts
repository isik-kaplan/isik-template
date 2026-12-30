// What says whose a secret is and what sort, which is no secret: `acme_pat_v1_`, `whsec_`.
const SAYS_WHAT_IT_IS = /^(?:[a-z0-9]+_[a-z]+_v\d+|whsec)_/

/** `secret` as it's shown until somebody asks to see it. Every one is as long, so not even that is told. */
export function hiddenSecret(secret: string): string {
  return `${SAYS_WHAT_IT_IS.exec(secret)?.[0] ?? ''}${'\u2022'.repeat(24)}`
}
