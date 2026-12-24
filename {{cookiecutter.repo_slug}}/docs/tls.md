# TLS and proxies

Who terminates TLS is a setting, not a choice made at generation: `COMPOSE_FILE` in `.env` with
`docker-compose.self-tls.yml` after `docker-compose.yml` has nginx do it, without it a load balancer in front does.
This project {% if cookiecutter.tls_termination == "self" %}starts out terminating its own{% else %}starts out behind a load balancer{% endif %}; `bash scripts/setup.sh` asks, and
writes `COMPOSE_FILE`, `{{ cookiecutter.config_prefix }}__HTTP_BIND` and `{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` to match. Either
way nginx stays in front of everything: only who holds the certificate changes.

## nginx terminates it

nginx serves `:443` off a certificate the `certbot` service
(see `docker-compose.self-tls.yml`) obtains and renews automatically via Let's Encrypt's HTTP-01 challenge,
which only works once `{{ cookiecutter.domain }}`, `api.{{ cookiecutter.domain }}`,
`admin.{{ cookiecutter.domain }}`, and `auth.{{ cookiecutter.domain }}` resolve, over real DNS, to
this host's public IP. Point DNS there *before* the first `docker compose up -d` - nginx starts
immediately either way (off a throwaway self-signed certificate, see
`{{ cookiecutter.project_slug }}-server/certificate.sh`), but every client sees that placeholder
cert, with a browser warning, until certbot's first real one lands - nginx switches to it within a
minute. Running this locally (names in `/etc/hosts`) never satisfies that challenge -
expect the self-signed cert there and either accept the browser warning or add it to your local
store yourself, the same way `.env.example`'s dev defaults already assume plain HTTP for local work
in the first place.

A deployment like this must be reachable on both `80` and `443` directly - nothing else
is meant to sit in front of it. That is also what `{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` defaults
to (`1`, nginx alone): nginx takes the client to be the address that many `X-Forwarded-For` entries
from the right (see [rate limits](rate-limits.md)), so a proxy added in front later has to append to that header and
raise the count by one.

## A load balancer terminates it

nginx serves plain HTTP (`:80`) only, and expects a TLS-terminating load balancer or
reverse proxy in front of it in any real deployment (a platform's own (Fly.io/Render/Railway/an
AWS ALB/Cloudflare), or your own nginx/Caddy on the same host), which forwards to this stack's
`server` container and sets `X-Forwarded-Proto` the way
`{{ cookiecutter.project_slug }}-server/template.nginx.conf`'s own comments describe - get that
wrong and `settings.py`'s `SECURE_PROXY_SSL_HEADER` trusts whatever the client sent instead,
which lets anyone choose the scheme of an emailed password-reset link. It must pass the browser's
`Host` through unchanged: nginx answers only this project's names and sets `X-Forwarded-Host` from
`Host` itself, so a balancer that rewrites it gets every request dropped. Add
`docker-compose.self-tls.yml` to `COMPOSE_FILE` instead if you'd rather nginx terminate TLS via certbot,
with no separate proxy to run.

That load balancer has to append to `X-Forwarded-For` rather than replace it, and
`{{ cookiecutter.config_prefix }}__TRUSTED_PROXY_COUNT` has to count it: nginx takes the client to be the address that
many entries from the right (see [rate limits](rate-limits.md)). Unset, it is `2` (the load balancer plus nginx), which `scripts/setup.sh`'s
deployment mode writes for you, adding one per further proxy. `.env.example` sets `1` for local
development, where the browser reaches nginx directly - left at `1` behind a load balancer, every
visitor shares its address and one rate-limit bucket.

nginx publishes on `127.0.0.1` only, which suits a load balancer on the same host. One on another host
(an AWS ALB, say) reaches it once `{{ cookiecutter.config_prefix }}__HTTP_BIND` is set to this host's private address. Firewall
that port to the load balancer alone: a request that reaches nginx directly skips it, so the proxy count
above trusts an `X-Forwarded-For` entry the client wrote, and nginx passes on the client's own
`X-Forwarded-Proto`, letting it choose the scheme of emailed links and OAuth redirects.

## How the frontend reaches the backend

The web app's server renders pages by calling the API itself - checking the session, reading the signed-in
person - and those calls go to `api.`/`auth.{{ cookiecutter.domain }}` *inside* the Docker network, where both names
are aliases of nginx (`docker-compose.yml`, the `server` service). They never leave the host, so what they meet
is nginx itself, not whatever terminates TLS in front of it:

- **A load balancer terminates TLS** (the default): nginx listens on plain http alone, so these calls go to
  `http://` whatever scheme the visitor used, and carry the visitor's scheme in `X-Forwarded-Proto` - the backend
  still sees the request as https, the way it sees the visitor's own.
- **nginx terminates it** (`docker-compose.self-tls.yml`): nginx's port 80 only redirects, so these calls keep the
  visitor's `https://`. The overlay tells the frontend so with `{{ cookiecutter.config_prefix }}_SERVER__TLS__TERMINATION=self`,
  beside nginx's own `{{ cookiecutter.config_prefix }}__TLS__TERMINATION`.

`{{ cookiecutter.project_slug }}-frontend/apps/web/src/lib/requestOrigin.ts` (`fetchOrigin`) and `lib/visitor.ts`
hold this. The symptom when it goes wrong: signing in succeeds, but every page then treats you as signed out -
the browser's own calls work while the server's own fail, which the frontend's log shows as a failed fetch to
`https://auth.{{ cookiecutter.domain }}`. Check that the two `TLS__TERMINATION` values agree with `COMPOSE_FILE`. CI
covers it: the e2e job signs in behind a TLS-terminating proxy with nginx's own https listener taken away
(`e2e/docker-compose.tls-proxy-for-e2e.yml`, `e2e/playwright/tests/auth/session-behind-a-proxy.spec.ts`).

## Local HTTPS

Some browser APIs exist only in a secure context - WebAuthn/passkeys, service workers, parts of the
clipboard API - so on this stack's plain `http://{{ cookiecutter.domain }}` they are simply undefined.
For local development only:

```
bash scripts/dev-tls.sh
docker compose up -d --force-recreate server frontend
```

It mints a certificate for `{{ cookiecutter.domain }}` and its `api.`/`admin.`/`auth.` subdomains into
`{{ cookiecutter.project_slug }}-server/dev-tls/` (gitignored) - with [mkcert](https://github.com/FiloSottile/mkcert)
if it's installed, so the browser trusts it outright, or self-signed otherwise, which needs a
click-through and still leaves WebAuthn off in Chromium (it refuses any certificate error). It also
adds `docker-compose.dev-tls.yml` to `COMPOSE_FILE` in `.env`, which publishes `:443` (override with
`{{ cookiecutter.config_prefix }}__HTTPS_PORT`) and hands the frontend the CA for its server-side
fetches. Plain HTTP keeps working beside it; `https://{{ cookiecutter.domain }}` is the secure one.
Rerunning it is safe - it keeps a still-valid certificate. Never run it on a real deployment: that
gets its TLS from the proxy in front of it.
