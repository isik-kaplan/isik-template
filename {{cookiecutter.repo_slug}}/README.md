# {{ cookiecutter.project_name }}

{{ cookiecutter.description }}

Generated from [isik-template](https://github.com/isik-kaplan/isik-template): a Django API and its jobs, a Next.js web app
with an admin{% if cookiecutter.include_mobile %}, an Expo mobile app{% endif %}, and the Docker Compose stack that runs them.

- **[SETUP.md](SETUP.md)**: everything to do before launch, in order.
- **[docs/INDEX.md](docs/INDEX.md)**: a page for each part, from [settings](docs/settings.md) to
  [notifications](docs/notifications.md).
- **[docs/development.md](docs/development.md)**: writing code here, and what the build holds it to.

## Start it

It is **not servable at plain `localhost`**: the session and CSRF cookies are shared across the app and its `api.`,
`admin.` and `auth.` subdomains, so they need a real registrable domain. Add to `/etc/hosts`:

```
127.0.0.1 {{ cookiecutter.domain }} api.{{ cookiecutter.domain }} admin.{{ cookiecutter.domain }} auth.{{ cookiecutter.domain }}
```

or point real DNS at these names if deploying instead. Then:

```
docker compose build
docker compose up -d
```

Two commands rather than `up -d --build`: `worker` and `scheduler` run `backend`'s image, and started before it is
built, compose may try to pull it instead.

Open {% if cookiecutter.tls_termination == "self" %}`https://{{ cookiecutter.domain }}`{% else %}`http://{{ cookiecutter.domain }}`{% endif %}, and the admin at {% if cookiecutter.tls_termination == "self" %}`https://admin.{{ cookiecutter.domain }}`{% else %}`http://admin.{{ cookiecutter.domain }}`{% endif %}.
{%- if cookiecutter.tls_termination == "self" %} Before the very first boot of
a deployment, read [TLS and proxies](docs/tls.md); locally the certificate is self-signed, with a browser warning.
{%- endif %} The first superuser is `admin` /
`admin-change-me`, from `.env`.

Generating the project wrote `.env` from `.env.example`, whose values work for local development. `bash scripts/setup.sh`
writes it again, for a real deployment too: it makes strong secrets and asks for the domain, mail, storage and the rest.

Nothing reloads code on its own: after changing the backend, run `docker compose restart backend worker scheduler`.
{%- set services = ["`database`", "`backup`", "`broker` (RabbitMQ)"] %}
{%- if cookiecutter.cache == "redis" %}{% set _ = services.append("`cache` (Redis)") %}{% endif %}
{%- if cookiecutter.storage != "disk" %}{% set _ = services.append("`storage` (Garage)") %}{% endif %}
{%- set _ = services.extend(["`backend`", "`worker`", "`scheduler`", "`frontend`"]) %}

The stack is {{ services | join(", ") }} and `server`, the nginx in front of them{% if cookiecutter.tls_termination == "self" %}, with `certbot` for its certificate{% endif %}.
Every request comes in through `server`.
{%- if cookiecutter.include_mobile %}

The mobile app runs beside the stack: `bin/{{ cookiecutter.repo_slug }} mobile ios` or `... android`. See [the mobile app](docs/mobile.md).
{%- endif %}

## Test it

```
docker compose up -d --wait database storage
bin/{{ cookiecutter.repo_slug }} test backend
cd {{ cookiecutter.project_slug }}-frontend && npm install && npm run lint && npm run test
```

The frontend needs Node {{ cookiecutter.node_version }} (`nvm use` reads `.nvmrc`). The end-to-end suite and everything else are in
[development.md](docs/development.md#testing).

## The command

`bin/{{ cookiecutter.repo_slug }}` runs the stack, the backend and the frontend from one name: `bin/{{ cookiecutter.repo_slug }} up`,
`bin/{{ cookiecutter.repo_slug }} migrate`, `bin/{{ cookiecutter.repo_slug }} test web`. `bin/{{ cookiecutter.repo_slug }} help` lists every
command, and any other word is a management command. See [the project's command](docs/command-line.md).

## Where things are

| Path | What it is |
|---|---|
| `{{ cookiecutter.project_slug }}/` | The backend: Django, one folder per app in `apps/`, `config.py` and `settings.py` in `{{ cookiecutter.project_slug }}/{{ cookiecutter.project_slug }}/` |
| `{{ cookiecutter.project_slug }}/properties/` | The backend's property tests |
| `{{ cookiecutter.project_slug }}-frontend/apps/web/` | The web app and the admin |
{%- if cookiecutter.include_mobile %}
| `{{ cookiecutter.project_slug }}-frontend/apps/mobile/` | The mobile app |
{%- endif %}
| `{{ cookiecutter.project_slug }}-frontend/packages/` | The API clients, generated and typed, and `brand`: the name and the icon |
| `{{ cookiecutter.project_slug }}-server/` | nginx |
| `e2e/` | The end-to-end suites and the stack they run against |
| `docs/`, `scripts/`, `bin/` | These pages, the project's scripts and its command |
| `.env.example` | Every setting, described; [docs/settings.md](docs/settings.md) is made from it |

## Keeping up with the template

`.template-version` says which release of the template this project came from. [Taking a newer one](docs/upgrading.md) is a
script and a merge.
