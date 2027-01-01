import ast
import json
import os
import re
import shutil
import subprocess
import tomllib
from pathlib import Path

import pytest
import yaml
from conftest import load_context


pytestmark = pytest.mark.usefixtures("skip_lockfile_generation")


CONTEXTS = sorted(path.stem for path in (Path(__file__).parent / "contexts").glob("*.json"))


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_bake_succeeds(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0
    assert result.exception is None
    assert result.project_path.is_dir()
    assert _missing_migrations(result.project_path / result.context["project_slug"]) == []


def _missing_migrations(backend):
    """Each dependency on a migration of the project's own that this bake left out."""
    ours = {path.parent.name for path in backend.glob("apps/*/migrations")}
    named = re.compile(r"^ {8}\('(\w+)', '(\d{4}_\w+)'\),$", re.MULTILINE)
    return [
        f"{path.parent.parent.name}.{path.stem} -> {app}.{name}"
        for path in backend.glob("apps/*/migrations/0*.py")
        for app, name in named.findall(path.read_text())
        if app in ours and not (backend / "apps" / app / "migrations" / f"{name}.py").exists()
    ]


def test_include_mobile_controls_whether_apps_mobile_exists(cookies):
    # minimal.json omits include_mobile, so it also covers cookiecutter.json's default.
    with_mobile = cookies.bake(extra_context=load_context("default"))
    assert with_mobile.exit_code == 0
    mobile_dir = with_mobile.project_path / f"{with_mobile.context['project_slug']}-frontend/apps/mobile"
    assert mobile_dir.is_dir()
    assert (mobile_dir / "package.json").is_file()

    without_mobile = cookies.bake(extra_context=load_context("minimal"))
    assert without_mobile.exit_code == 0
    no_mobile_dir = without_mobile.project_path / f"{without_mobile.context['project_slug']}-frontend/apps/mobile"
    assert not no_mobile_dir.exists()


def test_the_app_id_defaults_to_the_reversed_domain_in_a_form_both_stores_take(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "domain": "my-app.test"})
    assert result.exit_code == 0
    app_config = (
        result.project_path / f"{result.context['project_slug']}-frontend/apps/mobile/app.config.ts"
    ).read_text()
    assert "bundleIdentifier: 'test.myapp.mobile'" in app_config
    assert "package: 'test.myapp.mobile'" in app_config
    assert "ITSAppUsesNonExemptEncryption: false" in app_config


def test_an_app_id_answer_names_the_app_everywhere(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "app_id": "com.example.group.app"})
    assert result.exit_code == 0
    named = [
        path.relative_to(result.project_path).as_posix()
        for path in result.project_path.rglob("*")
        if path.is_file() and "com.example.group.app" in path.read_text(errors="ignore")
    ]
    assert any(path.endswith("app.config.ts") for path in named)
    assert any(path.endswith("config.py") for path in named)
    assert any("maestro" in path for path in named)


def test_repo_slug_derived_from_project_name(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "project_name": "My Cool App"})
    assert result.exit_code == 0
    assert result.project_path.name == "my-cool-app"


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_no_unrendered_jinja_in_output(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    # Files using a raw block legitimately keep Jinja-looking text, so find them by their source path.
    template_root = Path(__file__).parent.parent / "{{cookiecutter.repo_slug}}"
    raw_escaped_relative_paths = set()
    for source_path in template_root.rglob("*"):
        if not source_path.is_file():
            continue
        # Either spelling of the tag: "{%- raw" also strips the whitespace before it.
        if re.search(r"\{%-?\s*raw", source_path.read_text(errors="ignore")):
            relative = source_path.relative_to(template_root).as_posix()
            rendered_relative = relative.replace("{{cookiecutter.project_slug}}", result.context["project_slug"])
            raw_escaped_relative_paths.add(rendered_relative)

    for path in result.project_path.rglob("*"):
        relative = path.relative_to(result.project_path).as_posix()
        if not path.is_file() or relative in raw_escaped_relative_paths:
            continue
        # A picture is copied as it is, and its bytes can read as anything.
        if path.suffix == ".webp":
            continue
        text = path.read_text(errors="ignore")
        # GitHub Actions expressions start with "$"; an unrendered cookiecutter one never does.
        assert "{{" not in text.replace("${{", ""), f"unrendered Jinja expression in {path}"
        assert "{%" not in text, f"unrendered Jinja tag in {path}"


@pytest.mark.parametrize(
    ("license_name", "opening"),
    [
        ("MIT", "MIT License"),
        ("Apache-2.0", "This project is licensed under the Apache-2.0 license."),
        ("BSD-3-Clause", "BSD 3-Clause License"),
        ("GPL-3.0", "This project is licensed under the GPL-3.0 license."),
        ("Unlicense", "This is free and unencumbered software released into the public domain."),
        ("Proprietary", "All rights reserved."),
    ],
)
def test_license_file_matches_choice(cookies, license_name, opening):
    result = cookies.bake(extra_context={**load_context("default"), "license": license_name})
    assert result.exit_code == 0
    assert opening in (result.project_path / "LICENSE").read_text()


@pytest.mark.parametrize(
    "override,reason",
    [
        ({"project_name": ""}, "blank project_name"),
        ({"description": ""}, "blank description"),
        ({"author_name": ""}, "blank author_name"),
        ({"author_email": ""}, "blank author_email"),
        ({"domain": ""}, "blank domain"),
        ({"domain": "localhost"}, "bare localhost domain"),
        ({"domain": "admin.localhost"}, "*.localhost domain"),
        ({"domain": "no-dot-domain"}, "domain with no dot"),
        ({"domain": 'ex"ample.test'}, "domain with a quote"),
        ({"project_name": "My App (v2)"}, "project_name whose slugs aren't identifiers"),
        ({"project_name": "Test Project", "project_slug": "2fast"}, "project_slug starting with a digit"),
        ({"description": 'A "simple" app'}, "description with a double quote"),
    ],
)
def test_pre_gen_validation_rejects(cookies, override, reason):
    result = cookies.bake(extra_context={**load_context("default"), **override})
    assert result.exit_code != 0, f"expected rejection for {reason}"


def test_free_text_with_quotes_reaches_python_and_toml_intact(cookies):
    # tojson escaping: before it, a quote in any of these broke the hooks' own syntax.
    description = "A team's café & <app>"
    author_name = 'O\'Brien "Q" \\'
    result = cookies.bake(
        extra_context={**load_context("default"), "description": description, "author_name": author_name}
    )
    assert result.exit_code == 0, result.exception

    backend = result.project_path / result.context["project_slug"]
    pyproject = tomllib.loads((backend / "pyproject.toml").read_text())
    assert pyproject["project"]["description"] == description
    settings_py = (backend / result.context["project_slug"] / "settings.py").read_text()
    described = next(line for line in settings_py.splitlines() if '"DESCRIPTION":' in line)
    assert ast.literal_eval(described.split(":", 1)[1].strip().rstrip(",")) == description
    assert author_name in (result.project_path / "LICENSE").read_text()
    layout = result.project_path / f"{result.context['project_slug']}-frontend/apps/web/src/app/layout.tsx"
    assert f'  description: "{description}",' in layout.read_text()


def test_frontend_ci_runs_the_suites_in_the_dockerfile_tester_image(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    dockerfile = (result.project_path / f"{result.context['project_slug']}-frontend/apps/web/Dockerfile").read_text()
    # From `deps`, not `builder`: a unit run should not wait on a production build it never reads.
    assert "FROM deps AS tester" in dockerfile
    assert dockerfile.index("AS tester") < dockerfile.index("AS builder")
    ci = (result.project_path / ".github" / "workflows" / "ci.yml").read_text()
    jobs = {name: ci.split(f"\n  {name}:\n", 1)[1].split("\n\n  ", 1)[0] for name in ("frontend", "frontend-mutation")}
    for job in jobs.values():
        assert "--target tester" in job
        assert "setup-node" not in job
        assert "npm ci" not in job
    # One job per shard, each mutating its own files and gated by check-mutants rather than Stryker's break.
    assert "fromJSON(needs.frontend-mutation-shards.outputs.list)" in jobs["frontend-mutation"]
    assert "node scripts/mutation-shards.mjs ${{ matrix.shard }}" in jobs["frontend-mutation"]
    assert (
        "node ../../packages/mutation-check/check-mutants.mjs . --shard ${{ matrix.shard }}"
        in jobs["frontend-mutation"]
    )


def test_extra_languages_keep_translation_keys_typed(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    src = result.project_path / f"{result.context['project_slug']}-frontend/apps/web/src"
    config_ts = (src / "i18n" / "config.ts").read_text()
    # i18next.d.ts reads the English bundle off `resources`, so the regenerated config must export it.
    assert "export const resources = {" in config_ts
    assert "export type Translate = TFunction<Namespace[]>" in config_ts
    assert "import commonTr from '../locales/tr/common.json'" in config_ts
    assert (src / "i18n" / "i18next.d.ts").is_file()
    english = json.loads((src / "locales" / "en" / "common.json").read_text())
    turkish = json.loads((src / "locales" / "tr" / "common.json").read_text())
    assert turkish == {key: "" for key in english}


@pytest.mark.parametrize(("context_name", "backend"), [("default", "s3"), ("self-tls", "s3"), ("minimal", "disk")])
def test_object_storage_is_configured_everywhere_the_backend_runs(cookies, context_name, backend):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    prefix = result.context["config_prefix"]
    env_example = (result.project_path / ".env.example").read_text()
    # Garage's settings everywhere: the suite tests a bucket whichever backend runs.
    for key in ("BUCKET_NAME", "ENDPOINT_URL", "ACCESS_KEY_ID", "SECRET_ACCESS_KEY", "REGION_NAME"):
        assert f"\n{prefix}__STORAGE__{key}=" in env_example
    assert f"\n#{prefix}__STORAGE__BACKEND={backend}\n" in env_example
    # The suite writes to a real Garage, so every CI job that runs it has to start one.
    ci = (result.project_path / ".github" / "workflows" / "ci.yml").read_text()
    # Whichever of them its .env's profiles run, as a host would.
    started = [line.split("--wait-timeout 90 ", 1)[1] for line in ci.splitlines() if "--wait-timeout 90 " in line]
    assert started == ["database storage $(docker compose config --services | grep -x cache)"] * 3


def test_nginx_terminates_tls_through_the_self_tls_overlay(cookies):
    result = cookies.bake(extra_context=load_context("self-tls"))
    assert result.exit_code == 0

    project = result.project_path
    server_dir = f"{result.context['project_slug']}-server"
    prefix = result.context["config_prefix"]
    overlay = (project / "docker-compose.self-tls.yml").read_text()
    nginx_conf = (project / server_dir / "template.nginx.conf").read_text()
    env_example = (project / ".env.example").read_text()
    self_section = nginx_conf.split("# BEGIN tls=self", 1)[1].split("# END tls=self", 1)[0]

    assert "certbot:" in overlay
    assert '"443:443"' in overlay
    assert "letsencrypt:" in overlay
    assert f"{prefix}__TLS__TERMINATION: self" in overlay
    # This project starts out terminating its own; switching is the one COMPOSE_FILE line.
    assert "\nCOMPOSE_FILE=docker-compose.yml:docker-compose.self-tls.yml\n" in env_example
    assert f"\n{prefix}__HTTP_BIND=0.0.0.0\n" in env_example
    assert f"\n{prefix}__TLS__ACME_EMAIL=" in env_example
    assert "listen 443 ssl" in self_section
    assert "acme-challenge" in self_section
    # nginx is the edge, so its own scheme is the truth.
    assert "map $scheme $forwarded_proto {" in self_section
    # The placeholder lives outside certbot's live directory, which certbot refuses to issue into otherwise.
    certificate_sh = (project / server_dir / "certificate.sh").read_text()
    assert "/etc/letsencrypt/live" not in nginx_conf
    assert self_section.count("ssl_certificate /etc/nginx/certificate/fullchain.pem;") == 2
    assert "PLACEHOLDER_DIR=/etc/nginx/placeholder-cert" in certificate_sh
    assert "/server/certificate.sh" in (project / server_dir / "entrypoint.sh").read_text()


def test_a_load_balancer_terminates_tls_without_the_overlay(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    project = result.project_path
    server_dir = f"{result.context['project_slug']}-server"
    prefix = result.context["config_prefix"]
    compose = (project / "docker-compose.yml").read_text()
    nginx_conf = (project / server_dir / "template.nginx.conf").read_text()
    env_example = (project / ".env.example").read_text()
    external = nginx_conf.split("# BEGIN tls=external", 1)[1].split("# END tls=external", 1)[0]

    # docker-compose.yml alone publishes no 443, so a host proxy on 443 never collides with it.
    assert "certbot" not in compose
    assert '"443:443"' not in compose
    assert f"{prefix}__TLS__TERMINATION: external" in compose
    assert "\n#COMPOSE_FILE=\n" in env_example
    assert f"\n#{prefix}__TLS__ACME_EMAIL=" in env_example
    assert f"\n#{prefix}__HTTP_BIND=\n" in env_example
    assert "listen 443" not in external
    assert "acme-challenge" not in external
    # The load balancer terminated TLS, so nginx's own $scheme is always http: its header is forwarded instead.
    assert "map $http_x_forwarded_proto $forwarded_proto {" in external
    # The frontend's pages, its static files and the backend, in each section.
    assert nginx_conf.count("proxy_set_header X-Forwarded-Proto $forwarded_proto;") == 6
    assert "X-Forwarded-Proto $scheme" not in nginx_conf


@pytest.mark.parametrize("context_name", ["default", "self-tls"])
def test_nginx_drops_unknown_hosts_and_sets_the_forwarded_host_itself(cookies, context_name):
    """The frontend builds its URLs from the forwarded host, so no client may choose it: nginx's host, with the
    port only when it is the one published."""
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    nginx_conf = (result.project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()

    default_server = nginx_conf.split("listen 80 default_server;")[1].split("server {")[0]
    assert "return 444;" in default_server
    assert 'return 200 "ok";' in default_server
    assert nginx_conf.count("proxy_set_header X-Forwarded-Host $host$public_port;") == nginx_conf.count(
        "http://frontend_app;"
    )
    port_map = nginx_conf.split("map $http_host $public_port {")[1].split("\n    }")[0]
    assert 'default "";' in port_map
    assert "${NGINX_PUBLIC_PORTS}" in port_map


def test_self_tls_refuses_unknown_names_and_sends_hsts(cookies):
    result = cookies.bake(extra_context=load_context("self-tls"))
    assert result.exit_code == 0

    nginx_conf = (result.project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()

    assert "listen 443 ssl default_server;\n        ssl_reject_handshake on;" in nginx_conf
    assert 'add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;' in nginx_conf


def test_external_tls_sends_no_hsts_from_nginx(cookies):
    """Behind the load balancer nginx speaks plain http, where the header means nothing; Django sends it."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    nginx_conf = (result.project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()
    external = nginx_conf.split("# BEGIN tls=external", 1)[1].split("# END tls=external", 1)[0]

    assert "Strict-Transport-Security" not in external
    assert "ssl_reject_handshake" not in external


def test_ci_checks_the_production_settings(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    ci = yaml.safe_load((result.project_path / ".github" / "workflows" / "ci.yml").read_text())
    runs = [step.get("run", "") for step in ci["jobs"]["backend"]["steps"]]
    (deploy_check,) = [run for run in runs if "check --deploy" in run]
    assert f"-e {result.context['config_prefix']}__DEBUG=false" in deploy_check
    assert "--fail-level WARNING" in deploy_check


def test_the_workspace_holds_react_native_at_the_mobile_apps_own_pin(cookies):
    """Peers with open ranges (expo-*, google-signin) would otherwise hoist a newer one that jest-expo resolves."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    frontend = result.project_path / f"{result.context['project_slug']}-frontend"
    root = json.loads((frontend / "package.json").read_text())
    mobile = json.loads((frontend / "apps" / "mobile" / "package.json").read_text())

    assert root["overrides"]["react-native"] == mobile["dependencies"]["react-native"]


@pytest.mark.parametrize(("context_name", "only"), [("default", False), ("self-tls", True)])
def test_the_answer_on_signing_in_through_providers_only_is_each_readers_default(cookies, context_name, only):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    prefix = result.context["config_prefix"]
    backend = result.project_path / result.context["project_slug"]
    config_py = (backend / result.context["project_slug"] / "config.py").read_text()
    compose = yaml.safe_load((result.project_path / "docker-compose.yml").read_text())
    env_example = (result.project_path / ".env.example").read_text().splitlines()
    ci = yaml.safe_load((result.project_path / ".github" / "workflows" / "ci.yml").read_text())
    (deploy_check,) = [
        step["run"] for step in ci["jobs"]["backend"]["steps"] if "check --deploy" in step.get("run", "")
    ]

    assert f'"ONLY": boolean(missing_default={only})' in config_py
    frontend_env = compose["services"]["frontend"]["environment"]
    assert frontend_env[f"{prefix}__SOCIAL_LOGIN__ONLY"] == f"${{{prefix}__SOCIAL_LOGIN__ONLY:-{str(only).lower()}}}"
    assert f"#{prefix}__SOCIAL_LOGIN__ONLY={str(only).lower()}" in env_example
    # With DEBUG off, SOCIAL_LOGIN__ONLY refuses to start with no provider.
    assert (f"-e {prefix}__SOCIAL_LOGIN__PROVIDERS=" in deploy_check) is only


@pytest.mark.parametrize(
    ("context_name", "env_example_line"),
    [
        # nginx is the edge: nothing to set, and local development has the same shape as production.
        ("self-tls", "#{prefix}__TRUSTED_PROXY_COUNT="),
        # A load balancer sits in front in production, but not in local development.
        ("default", "{prefix}__TRUSTED_PROXY_COUNT=1"),
    ],
)
def test_trusted_proxy_count_follows_who_terminates_tls(cookies, context_name, env_example_line):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    prefix = result.context["config_prefix"]
    backend = result.project_path / result.context["project_slug"]
    config_py = (backend / result.context["project_slug"] / "config.py").read_text()
    compose = (result.project_path / "docker-compose.yml").read_text()
    entrypoint = (result.project_path / f"{result.context['project_slug']}-server" / "entrypoint.sh").read_text()
    env_example = (result.project_path / ".env.example").read_text().splitlines()
    setup_sh = (result.project_path / "scripts" / "setup.sh").read_text()

    # nginx works the client out, once, and tells the backend (apps/common/client_ip.py).
    assert "TRUSTED_PROXY_COUNT" not in config_py
    assert f"{prefix}__TRUSTED_PROXY_COUNT: ${{{prefix}__TRUSTED_PROXY_COUNT:-}}" in compose
    # Unset: nginx alone when it terminates TLS, the load balancer plus nginx when one does.
    assert '[ -n "$proxy_count" ] || proxy_count="$([ "$tls" = self ] && echo 1 || echo 2)"' in entrypoint
    assert env_example_line.format(prefix=prefix) in env_example
    assert 'set_var "${PREFIX}__TRUSTED_PROXY_COUNT"' in setup_sh


def test_credential_key_is_documented_and_generated_for_a_deployment(cookies):
    # Optional locally (an EncryptedField just refuses to store), but setup.sh mints one for a deployment.
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    key = f"{result.context['config_prefix']}__CREDENTIAL_KEY"
    env_example = (result.project_path / ".env.example").read_text()
    setup = (result.project_path / "scripts" / "setup.sh").read_text()
    config = result.project_path / result.context["project_slug"] / result.context["project_slug"] / "config.py"

    assert f"\n#{key}=\n" in env_example
    assert 'set_var "${PREFIX}__CREDENTIAL_KEY"' in setup
    assert '"CREDENTIAL_KEY": string(missing_default="")' in config.read_text()


def test_log_sinks_are_named_after_the_project(cookies):
    # The audit logger's LOGGING entry is matched by name; a mismatch would leave it propagating.
    result = cookies.bake(extra_context={**load_context("default"), "project_name": "Audit Me"})
    assert result.exit_code == 0

    slug = result.context["project_slug"]
    backend = result.project_path / slug
    emit = (backend / "apps" / "common" / "logging" / "emit.py").read_text()
    settings = (backend / slug / "settings.py").read_text()
    env_example = (result.project_path / ".env.example").read_text()

    assert f'logging.getLogger("{slug}")' in emit
    assert f'logging.getLogger("{slug}.audit")' in emit
    assert f'"{slug}.audit": {{"level": "INFO", "handlers": ["stdout"], "propagate": False}}' in settings
    assert "start_sentry(" in settings
    assert "sentry_sdk.init(" not in settings
    for name in ("FORMAT", "REQUESTS", "SLOW_REQUEST_MS"):
        assert f"#{result.context['config_prefix']}__LOGGING__{name}=" in env_example


@pytest.mark.parametrize(("context_name", "union"), [("default", '"en" | "tr"'), ("minimal", '"en"')])
def test_the_generated_api_client_carries_the_languages_answer(cookies, context_name, union):
    # The language enum is the one place the generated schema.ts depends on an answer.
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    schema = result.project_path / f"{result.context['project_slug']}-frontend/packages/api/src/schema.ts"
    assert f"        UserLanguage: {union};\n" in schema.read_text()


def test_the_contract_checks_are_wired_into_pre_commit_and_ci(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0
    slug = result.context["project_slug"]

    config = yaml.safe_load((result.project_path / ".pre-commit-config.yaml").read_text())
    hooks = {hook["id"]: hook for repo in config["repos"] for hook in repo["hooks"]}
    assert hooks["openapi-check"]["entry"] == "scripts/pre-commit/openapi_check.sh"
    assert hooks["layout-check"]["entry"] == f"python {slug}/scripts/layout_check.py"
    assert os.access(result.project_path / "scripts/pre-commit/openapi_check.sh", os.X_OK)
    assert (result.project_path / slug / "scripts/layout_check.py").is_file()

    ci = yaml.safe_load((result.project_path / ".github/workflows/ci.yml").read_text())
    (pre_commit,) = [step for step in ci["jobs"]["lint"]["steps"] if step.get("name") == "Run pre-commit"]
    skipped = pre_commit["env"]["SKIP"].split(",")
    # layout-check needs nothing but Python, so the fast job keeps it; openapi-check runs in `schema`.
    assert "openapi-check" in skipped
    assert "layout-check" not in skipped
    assert "scripts/pre-commit/openapi_check.sh" in [step.get("run") for step in ci["jobs"]["schema"]["steps"]]
    assert "schema" in ci["jobs"]["e2e"]["needs"]


@pytest.mark.parametrize("context_name", ["default", "minimal"])
def test_every_verified_by_names_a_test_file_the_bake_ships(cookies, context_name):
    # A `verified_by` exempts its mutant from the re-run, so a missing test file would check nothing.
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0
    backend = result.project_path / result.context["project_slug"]
    equivalents = tomllib.loads((backend / "mutation-equivalents.toml").read_text())
    exemptions = tomllib.loads((backend / "mutation-exemptions.toml").read_text())

    assert all("__mutmut__" in name for name in equivalents)
    assert not any("__mutmut_" in name for name in exemptions)
    for name, entry in equivalents.items():
        if "verified_by" in entry:
            path, _, test = entry["verified_by"].partition("::")
            assert f"def {test}(" in (backend / path).read_text(), name


def test_tls_termination_external_offers_local_https_as_an_override(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    server_dir = result.project_path / f"{result.context['project_slug']}-server"
    nginx_conf = (server_dir / "template.nginx.conf").read_text()
    override = (result.project_path / "docker-compose.dev-tls.yml").read_text()
    env_example = (result.project_path / ".env.example").read_text()
    script = result.project_path / "scripts" / "dev-tls.sh"

    # Both server blocks include the snippet, so :443 serves exactly the routes :80 does.
    assert nginx_conf.count("include /etc/nginx/extra-listen/*.conf;") == 2
    assert "__HTTPS_PORT:-443}:443" in override
    assert "dev-tls:/etc/nginx/extra-listen:ro" in override
    assert "dev-tls:/etc/dev-tls:ro" in override
    assert os.access(script, os.X_OK)
    assert "listen 443 ssl;" in script.read_text()
    assert (server_dir / "dev-tls" / ".gitignore").exists()
    assert "dev-tls" in (server_dir / ".dockerignore").read_text()
    assert f"{result.context['config_prefix']}__HTTPS_PORT" in env_example
    assert "NODE_EXTRA_CA_CERTS" in env_example


def test_local_https_refuses_while_nginx_terminates_tls(cookies):
    """Kept in every project, for switching; while the overlay is on, nginx already serves https."""
    result = cookies.bake(extra_context=load_context("self-tls"))
    assert result.exit_code == 0

    shutil.copy(result.project_path / ".env.example", result.project_path / ".env")
    assert (result.project_path / "docker-compose.dev-tls.yml").exists()
    proc = subprocess.run(["bash", "scripts/dev-tls.sh"], cwd=result.project_path, capture_output=True, text=True)
    assert proc.returncode == 1
    assert "already serves https" in proc.stderr


def test_uwsgi_stops_on_sigterm_and_names_its_worker_count_once(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    ini = (result.project_path / result.context["project_slug"] / "uwsgi.ini").read_text()
    keys = [line.split("=", 1)[0].strip() for line in ini.splitlines() if "=" in line and not line.startswith(";")]

    # Without it uWSGI 2.0 reads `docker stop`'s SIGTERM as a reload.
    assert "die-on-term" in keys
    # `workers` is an alias of `processes`, so two of them leave one silently overriding the other.
    assert [key for key in keys if key in ("processes", "workers")] == ["processes"]
    assert "harakiri" in keys


def test_the_backend_venv_lives_outside_the_bind_mounted_source(cookies):
    """Compose re-attaches anonymous volumes, so a venv in one hides the rebuilt image's dependencies."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    compose = yaml.safe_load((result.project_path / "docker-compose.yml").read_text())
    mounts = [volume for service in compose["services"].values() for volume in service.get("volumes", [])]
    assert not [volume for volume in mounts if ".venv" in volume]

    dockerfile = (result.project_path / result.context["project_slug"] / "Dockerfile").read_text()
    assert "ENV UV_PROJECT_ENVIRONMENT=/venv" in dockerfile
    assert 'ENV PATH="/venv/bin:$PATH"' in dockerfile


NAME_REQUIREMENTS = json.loads(Path(__file__).parent.parent.joinpath("cookiecutter.json").read_text())[
    "name_requirement"
]


@pytest.mark.parametrize("requirement", NAME_REQUIREMENTS)
def test_each_name_requirement_bakes_into_the_default_it_names(cookies, requirement):
    """The backend's own tests cover every requirement whichever is set; this checks the bake defaults to one."""
    result = cookies.bake(extra_context={**load_context("default"), "name_requirement": requirement})
    assert result.exit_code == 0

    slug = result.context["project_slug"]
    project = result.project_path
    config = (project / slug / slug / "config.py").read_text()
    prefix = result.context["config_prefix"]
    env_example = (project / ".env.example").read_text()
    compose = (project / "docker-compose.yml").read_text()
    web = (project / f"{slug}-frontend" / "apps" / "web" / "src" / "config" / "public.ts").read_text()
    mobile = (project / f"{slug}-frontend" / "apps" / "mobile" / "lib" / "nameRequirement.ts").read_text()

    assert f'"NAME_REQUIREMENT": string(missing_default="{requirement}")' in config
    assert f"#{prefix}__ACCOUNTS__NAME_REQUIREMENT={requirement}\n" in env_example
    assert f"{prefix}__ACCOUNTS__NAME_REQUIREMENT:-{requirement}}}" in compose
    assert f"missingDefault: '{requirement}'" in web
    assert f"?? '{requirement}'" in mobile
    # Every project can switch to one with a handle, so the superuser's is always there to use.
    assert f"{prefix}__SETUP__SUPERUSER__USERNAME=admin" in env_example
    assert f"{prefix}__SETUP__SUPERUSER__EMAIL=admin@" in env_example


MFA_PRESETS = json.loads(Path(__file__).parent.parent.joinpath("cookiecutter.json").read_text())["mfa_required"]


@pytest.mark.parametrize("required", MFA_PRESETS)
def test_each_mfa_preset_bakes_into_the_default_it_names(cookies, required):
    """Who must have a second factor is MFA__REQUIRED's default; the backend's tests cover each whichever is set."""
    result = cookies.bake(extra_context={**load_context("default"), "mfa_required": required})
    assert result.exit_code == 0

    slug = result.context["project_slug"]
    prefix = result.context["config_prefix"]
    config = (result.project_path / slug / slug / "config.py").read_text()
    env_example = (result.project_path / ".env.example").read_text()

    assert f'"REQUIRED": string(missing_default="{required}")' in config
    assert f"#{prefix}__MFA__REQUIRED={required}\n" in env_example


APP_SESSION_DAYS = json.loads(Path(__file__).parent.parent.joinpath("cookiecutter.json").read_text())[
    "app_session_days"
]


@pytest.mark.parametrize("days", APP_SESSION_DAYS)
def test_each_app_session_lifetime_bakes_into_the_default_it_names(cookies, days):
    """How long the app stays signed in is ACCOUNTS__APP_SESSION_DAYS's default; the backend's tests cover each."""
    result = cookies.bake(extra_context={**load_context("default"), "app_session_days": days})
    assert result.exit_code == 0

    slug = result.context["project_slug"]
    prefix = result.context["config_prefix"]
    config = (result.project_path / slug / slug / "config.py").read_text()
    env_example = (result.project_path / ".env.example").read_text()

    assert f'"APP_SESSION_DAYS": string(missing_default="{days}")' in config
    assert f"#{prefix}__ACCOUNTS__APP_SESSION_DAYS={days}\n" in env_example


def test_an_unknown_name_requirement_is_refused(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "name_requirement": "nickname_only"})

    assert result.exit_code != 0


def _brand_icon(result):
    return result.project_path / f"{result.context['project_slug']}-frontend" / "packages" / "brand" / "icon.png"


def test_the_icon_given_at_bake_time_is_the_one_every_size_is_drawn_from(cookies, tmp_path):
    icon = tmp_path / "icon.png"
    icon.write_bytes(b"\x89PNG\r\n\x1a\n" + (13).to_bytes(4, "big") + b"IHDR" + (512).to_bytes(4, "big") * 2 + b"rest")

    result = cookies.bake(extra_context={**load_context("default"), "icon": str(icon)})

    assert result.exit_code == 0, result.exception
    assert _brand_icon(result).read_bytes() == icon.read_bytes()


def test_without_an_icon_the_placeholder_is_copied_as_it_is(cookies):
    result = cookies.bake(extra_context=load_context("default"))

    template_icon = Path(__file__).parent.parent.joinpath(
        "{{cookiecutter.repo_slug}}", "{{cookiecutter.project_slug}}-frontend", "packages", "brand", "icon.png"
    )
    assert _brand_icon(result).read_bytes() == template_icon.read_bytes()


def test_a_bad_icon_stops_the_bake(cookies, tmp_path):
    icon = tmp_path / "icon.png"
    icon.write_bytes(b"not a png at all, just some bytes")

    result = cookies.bake(extra_context={**load_context("default"), "icon": str(icon)})

    assert result.exit_code != 0


@pytest.mark.parametrize("context_name", ["default", "minimal"])
def test_every_project_gives_staff_their_controls_over_scheduled_tasks(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    root = result.project_path
    slug = result.context["project_slug"]
    web = root / f"{slug}-frontend/apps/web/src"

    assert result.exit_code == 0, result.exception
    assert (root / slug / "apps/scheduling").exists()
    assert (web / "app/admin/scheduled-tasks").exists()
    assert (web / "components/app-admin/ScheduledTaskActions.tsx").exists()
    assert (root / "e2e/playwright/tests/admin").exists()
    assert "scheduling" in (root / slug / slug / "settings.py").read_text()


def test_a_shell_on_another_node_is_refused_the_install_not_warned(cookies):
    """On another major, the web suite once collected a tenth of its tests and blamed a random file."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0
    frontend = result.project_path / f"{result.context['project_slug']}-frontend"
    node = result.context["node_version"]

    assert (result.project_path / ".nvmrc").read_text().strip() == node
    assert json.loads((frontend / "package.json").read_text())["engines"] == {"node": f"{node}.x"}
    assert "engine-strict=true" in (frontend / ".npmrc").read_text().splitlines()
    assert f"FROM node:{node}-alpine" in (frontend / "apps/web/Dockerfile").read_text()


def test_a_project_generated_without_the_oauth_provider_has_none_of_its_code(cookies):
    """Personal access tokens are their own model, so they stay, as does the scope checklist they share."""
    result = cookies.bake(extra_context={**load_context("default"), "oauth_provider": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    web = root / f"{slug}-frontend" / "apps" / "web" / "src"

    assert not (root / slug / "apps" / "oauth_provider").exists()
    assert not (root / slug / "properties" / "oauth_provider").exists()
    gone = ("app/applications", "app/admin/app-approvals", "app/device", "app/auth/oauth", "components/app-device")
    for screen in gone:
        assert not (web / screen).exists(), screen
    assert not (web / "components" / "app-auth" / "ConsentSignOut.tsx").exists()
    assert not (root / "e2e" / "playwright" / "tests" / "auth" / "oauth-provider.spec.ts").exists()
    mobile = root / f"{slug}-frontend" / "apps" / "mobile"
    for screen in ("applications.tsx", "device.tsx", "registered"):
        assert not (mobile / "app" / "(authenticated)" / "profile" / screen).exists(), screen
    assert not (mobile / "lib" / "applications.ts").exists()
    assert (web / "components" / "app-applications" / "ScopeChecklist.tsx").exists()
    assert (root / slug / "apps" / "tokens" / "models" / "personal_access_token.py").exists()
    settings = (root / slug / slug / "settings.py").read_text()
    assert "oauth2_provider" not in settings
    assert 'OAUTH_PROVIDER_MODE = "off"' in settings
    assert "django-oauth-toolkit" not in (root / slug / "pyproject.toml").read_text()
    assert "OAUTH_PROVIDER__" not in (root / ".env.example").read_text()
    schema = root / f"{slug}-frontend" / "packages" / "api" / "src" / "schema.ts"
    assert "/v0/oauth-applications/" not in schema.read_text()


def test_a_project_generated_without_personal_access_tokens_has_none_of_their_code(cookies):
    """The settings page keeps its two-factor setting; long-lived tokens were the only feature to grant."""
    result = cookies.bake(extra_context={**load_context("default"), "personal_access_tokens": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    users, web = root / slug / "apps" / "users", root / f"{slug}-frontend" / "apps" / "web"

    for module in ("models/personal_access_token.py", "authentication.py", "personal_access_tokens.py", "schema.py"):
        assert not (users / module).exists(), module
    assert not (web / "src" / "app" / "profile" / "(tabs)" / "tokens").exists()
    assert not (web / "src" / "components" / "app-auth" / "PersonalAccessTokensList.tsx").exists()
    # The other two reach what they check through a token.
    for spec in ("personal-access-tokens", "notifications", "settings"):
        assert not (root / "e2e" / "playwright" / "tests" / "profile" / f"{spec}.spec.ts").exists(), spec
    settings = (root / slug / slug / "settings.py").read_text()
    assert "PersonalAccessTokenAuthentication" not in settings
    assert "PERSONAL_ACCESS_TOKENS_ENABLED = False" in settings
    assert "two_factor_required" in (root / slug / "apps" / "features" / "declarations.py").read_text()
    assert "PERSONAL_ACCESS_TOKENS__" not in (root / ".env.example").read_text()
    schema = root / f"{slug}-frontend" / "packages" / "api" / "src" / "schema.ts"
    assert "/v0/personal-access-tokens/" not in schema.read_text()


def test_a_project_generated_without_invitations_has_none_of_their_code(cookies):
    """Signup goes back to answering the site settings' policy alone, with no invitation to carry."""
    result = cookies.bake(extra_context={**load_context("default"), "invitations": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    apps, web = root / slug / "apps", root / f"{slug}-frontend" / "apps" / "web"

    assert not (apps / "invitations").exists()
    assert not (root / slug / "templates" / "invitations").exists()
    for gone in ("app/admin/invitations", "app/admin/join-links", "app/auth/invitation", "components/app-invitations"):
        assert not (web / "src" / gone).exists(), gone
    assert not (web / "properties" / "browser" / "components" / "invitations.property.tsx").exists()
    assert not (root / "e2e" / "playwright" / "tests" / "auth" / "invitations.spec.ts").exists()
    settings = (root / slug / slug / "settings.py").read_text()
    assert "apps.invitations" not in settings and "INVITATIONS_ENABLED = False" in settings
    assert "invitations:issue" not in (apps / "users" / "permissions.py").read_text()
    assert "INVITATIONS__" not in (root / ".env.example").read_text()
    assert "INVITATIONS" not in (web / "src" / "config" / "public.ts").read_text()
    schema = root / f"{slug}-frontend" / "packages" / "api" / "src" / "schema.ts"
    assert "/v0/invitations/" not in schema.read_text()
    # The sign-up policy keeps its "invitations" choice, which the API refuses here.
    policy = ("site_settings", "SiteSettingsForm")
    leftovers = [
        path.relative_to(root)
        for path in [*(root / slug).rglob("*.py"), *(web / "src").rglob("*.ts*")]
        if "migrations" not in path.parts
        and not any(name in path.name for name in policy)
        and "invitations" in path.read_text()
    ]
    assert leftovers == []


def test_a_project_generated_without_billing_has_none_of_its_code(cookies):
    """Deleting an account still answers whether a store plan renews: never, with no subscriptions."""
    result = cookies.bake(extra_context={**load_context("default"), "billing": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    mobile = root / f"{slug}-frontend" / "apps" / "mobile"

    assert not (root / slug / "apps" / "billing").exists()
    assert not (root / slug / "properties" / "billing").exists()
    for gone in ("billing", "notifications/subscription_changed", "notifications/trial_ending"):
        assert not (root / slug / "templates" / gone).exists(), gone
    assert "BILLING" not in (root / slug / "apps" / "notifications" / "visible_kinds.py").read_text()
    for gone in (
        "app/(authenticated)/profile/membership.tsx",
        "lib/billing.ts",
        "lib/purchases.ts",
        "__tests__/app/(authenticated)/profile/membership.test.tsx",
        "__tests__/lib/billing.test.ts",
        "__tests__/lib/purchases.test.ts",
        "properties/app/signedIn/membership.property.tsx",
        "properties/lib/purchases.property.ts",
    ):
        assert not (mobile / gone).exists(), gone
    assert "react-native-purchases" not in (mobile / "package.json").read_text()
    settings = (root / slug / slug / "settings.py").read_text()
    assert "apps.billing" not in settings and "BILLING_ENABLED = False" in settings
    assert '"revenuecat"' not in settings
    # A mail server's reports come in through isik's inbound webhooks, kept in the notifications app without billing.
    assert (root / slug / "apps" / "notifications" / "models" / "inbound_event.py").exists()
    assert "billing" not in (root / slug / "pyproject.toml").read_text()
    assert "BILLING__" not in (root / ".env.example").read_text()
    assert "REVENUECAT" not in (root / "README.md").read_text()
    schema = (root / f"{slug}-frontend" / "packages" / "api" / "src" / "schema.ts").read_text()
    assert "/v0/subscriptions/" not in schema and "store_subscription_renews" in schema
    leftovers = [
        path.relative_to(root)
        for path in [*(root / slug).rglob("*.py"), *mobile.rglob("*.ts*")]
        if "node_modules" not in path.parts and "purchases" in path.read_text()
    ]
    assert leftovers == []


def test_a_project_generated_without_offline_has_none_of_its_code(cookies):
    """The site settings keep their columns: every project has the same site settings table."""
    result = cookies.bake(extra_context={**load_context("default"), "offline": "excluded"})
    assert result.exit_code == 0, result.exception
    backend = result.project_path / result.context["project_slug"]

    assert not (backend / "apps/offline").exists() and not (backend / "properties/offline").exists()
    assert not (result.project_path / "docs/offline.md").exists()
    migrations = [path.name for path in backend.glob("apps/*/migrations/*offline.py")]
    assert migrations == ["0010_site_settings_offline.py"]
    for path in backend.rglob("*.py"):
        source = path.read_text()
        assert "isik.django.apps.sync" not in source and "apps.offline" not in source, path
        assert "sync-protocol" not in source, path

    frontend = result.project_path / f"{result.context['project_slug']}-frontend"
    names = re.compile(
        r"OfflineProvider|OfflinePanel|useOffline|useStaffEdit|DeviceCopy|expo-sqlite|lib/offline|offline-copy"
    )
    leftovers = [
        path.relative_to(frontend)
        for path in frontend.rglob("*")
        if path.is_file()
        and path.suffix in {".ts", ".tsx", ".js", ".mjs", ".json"}
        and "node_modules" not in path.parts
        and names.search(path.read_text())
    ]
    assert leftovers == []


def test_a_project_generated_without_profile_photos_has_none_of_their_code(cookies):
    """The site setting's column stays, as the other switches' do: only the photos themselves are left out."""
    result = cookies.bake(extra_context={**load_context("default"), "profile_photo": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    frontend = root / f"{slug}-frontend"
    web, mobile = frontend / "apps" / "web", frontend / "apps" / "mobile"

    names = re.compile(
        r"ProfilePhoto|PersonPhoto|photoUrl|photo_path|photosOn|photos_on|profile-photo|expo-image-picker"
    )
    looked_in = [
        *(root / slug).rglob("*.py"),
        *(path for part in ("src", "properties") for path in (web / part).rglob("*.ts*")),
        *(
            path
            for part in ("app", "components", "lib", "jest", "__tests__", "properties")
            for path in (mobile / part).rglob("*.*s*")
        ),
        *(mobile / name for name in ("package.json", "app.config.ts")),
        *(frontend / "packages" / "api" / "src").glob("*.ts"),
    ]
    assert [path.relative_to(root) for path in looked_in if names.search(path.read_text() + path.name)] == []
    assert "PROFILE_PHOTO = False" in (root / slug / slug / "settings.py").read_text()
    assert "PROFILE_PHOTO" not in (root / ".env.example").read_text()


def test_a_project_generated_without_data_exports_has_none_of_their_code(cookies):
    """The site settings' columns stay, as the other switches' do. The phone's files are the photos' too."""
    without = {"data_export": "excluded", "profile_photo": "excluded"}
    result = cookies.bake(extra_context={**load_context("default"), **without})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    frontend = root / f"{slug}-frontend"
    web, mobile = frontend / "apps" / "web", frontend / "apps" / "mobile"

    names = re.compile(r"DataExport|isik\.exports|apps\.exports|EXPORT_USER|users:export:user|expo-file-system")
    looked_in = [
        *(root / slug).rglob("*.py"),
        *(path for part in ("src", "properties") for path in (web / part).rglob("*.ts*")),
        *(
            path
            for part in ("app", "components", "lib", "jest", "__tests__", "properties")
            for path in (mobile / part).rglob("*.*s*")
            # Unused strings go once the frontend is installed.
            if "locales" not in path.parts
        ),
        mobile / "package.json",
        *(frontend / "packages" / "api" / "src").glob("*.ts"),
    ]
    assert [path.relative_to(root) for path in looked_in if names.search(path.read_text() + path.name)] == []
    assert not (root / slug / "apps" / "exports").exists()
    assert not (root / slug / "templates" / "notifications" / "data_export").exists()
    assert "DATA_EXPORT" not in (root / ".env.example").read_text()


def test_a_project_generated_without_people_exports_has_none_of_their_code(cookies):
    """The site settings' column stays, as the other switches' do."""
    result = cookies.bake(extra_context={**load_context("default"), "people_export": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    frontend = root / f"{slug}-frontend"
    web = frontend / "apps" / "web"

    names = re.compile(r"PeopleExport|peopleExport|people\.export|EXPORT_PEOPLE|export:people|isik\.django\.tabular")
    looked_in = [
        *(root / slug).rglob("*.py"),
        *(root / slug / "templates").rglob("*.*"),
        # Unused strings go once the frontend is installed.
        *(path for part in ("src", "properties") for path in (web / part).rglob("*.ts*")),
        *(frontend / "packages" / "api" / "src").glob("*.ts"),
        *(root / "docs").glob("*.md"),
        root / ".env.example",
    ]
    assert [path.relative_to(root) for path in looked_in if names.search(path.read_text() + path.name)] == []
    assert not (root / slug / "templates" / "notifications" / "people_export").exists()
    assert not (web / "src" / "app" / "admin" / "people" / "exports").exists()


def test_data_exports_without_impersonation_refuse_no_support(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "impersonation": "excluded"})
    assert result.exit_code == 0
    exports = result.project_path / result.context["project_slug"] / "apps" / "exports"

    assert not (exports / "api" / "permissions" / "themselves_alone.py").exists()
    assert [path for path in exports.rglob("*.py") if "mpersonat" in path.read_text()] == []


@pytest.mark.parametrize(("answer", "starts"), [("on", "True"), ("off", "False")])
def test_the_billing_answer_is_where_its_switch_starts(cookies, answer, starts):
    result = cookies.bake(extra_context={**load_context("default"), "billing": answer})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]

    config = (root / slug / slug / "config.py").read_text()
    billing = config[config.index('"BILLING": {') :]
    assert f'"ENABLED": boolean(missing_default={starts})' in billing.split("},")[0]
    switch = (root / f"{slug}-frontend" / "apps" / "mobile" / "lib" / "billing.ts").read_text()
    assert f"?? '{starts.lower()}'" in switch


@pytest.mark.parametrize(("answer", "starts"), [("on", "True"), ("off", "False")])
def test_the_invitations_answer_is_where_their_switch_starts(cookies, answer, starts):
    result = cookies.bake(extra_context={**load_context("default"), "invitations": answer})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]

    config = (root / slug / slug / "config.py").read_text()
    invitations = config[config.index('"INVITATIONS": {') :]
    assert f'"ENABLED": boolean(missing_default={starts})' in invitations.split("},")[0]
    assert f"__INVITATIONS__ENABLED:-{starts.lower()}}}" in (root / "docker-compose.yml").read_text()
    public = (root / f"{slug}-frontend" / "apps" / "web" / "src" / "config" / "public.ts").read_text()
    assert f"INVITATIONS: {{ ENABLED: boolean({{ missingDefault: {starts.lower()} }}) }}" in public


def test_a_project_generated_without_legal_documents_has_no_documents_app_and_keeps_the_attachments(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "legal_documents": "excluded"})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]
    apps, web = root / slug / "apps", root / f"{slug}-frontend" / "apps" / "web"

    assert not (apps / "documents").exists()
    assert not (root / slug / "properties" / "documents").exists()
    for module in ("api/viewsets/attachment.py", "api/viewsets/attachment_library.py", "tasks.py"):
        assert (apps / "attachments" / module).is_file(), module
    assert not (web / "src" / "app" / "docs" / "legal").exists()
    assert not (web / "src" / "app" / "admin" / "documents").exists()
    assert not (web / "src" / "lib" / "legalDocuments.ts").exists()
    assert not (web / "src" / "lib" / "legalDocumentList.ts").exists()
    for kept in ("app/admin/attachments/page.tsx", "app/admin/libraries/page.tsx", "app/docs/storage/page.tsx"):
        assert (web / "src" / kept).is_file(), kept
    assert not (root / "e2e" / "playwright" / "tests" / "legal" / "legal-pages.spec.ts").exists()
    assert not (root / f"{slug}-frontend" / "apps" / "mobile" / "lib" / "legalDocuments.ts").exists()
    asking = [
        path.relative_to(root)
        for folder in (root / f"{slug}-frontend", root / "e2e")
        for path in folder.rglob("*")
        if path.is_file()
        and path.suffix in {".ts", ".tsx", ".json", ".mjs"}
        # The words a report may name are the same in every project.
        and path.name not in {"schema.ts", "addresses.ts"}
        and any(word in path.read_text() for word in ("AgreementGate", "useAgreements", "document-agreements"))
    ]
    assert asking == []
    settings = (root / slug / slug / "settings.py").read_text()
    assert "apps.documents" not in settings and "LEGAL_DOCUMENTS" not in settings
    assert "apps.attachments.apps.AttachmentsConfig" in settings
    assert '"attachments:manage:attachment"' in (apps / "users" / "permissions.py").read_text()
    assert "documents:manage:legal" not in (apps / "users" / "permissions.py").read_text()
    assert "LEGAL_DOCUMENTS" not in (root / ".env.example").read_text()
    assert "LEGAL_DOCUMENTS" not in (web / "src" / "config" / "public.ts").read_text()
    leftovers = [
        path.relative_to(root)
        for path in (root / slug).rglob("*.py")
        if "migrations" not in path.parts and "apps.documents" in path.read_text()
    ]
    assert leftovers == []


@pytest.mark.parametrize(("answer", "starts"), [("on", "True"), ("off", "False")])
def test_the_personal_access_tokens_answer_is_where_their_switch_starts(cookies, answer, starts):
    result = cookies.bake(extra_context={**load_context("default"), "personal_access_tokens": answer})
    assert result.exit_code == 0
    root, slug = result.project_path, result.context["project_slug"]

    assert f'"ENABLED": boolean(missing_default={starts})' in (root / slug / slug / "config.py").read_text()
    assert f"__PERSONAL_ACCESS_TOKENS__ENABLED:-{starts.lower()}}}" in (root / "docker-compose.yml").read_text()
    public = (root / f"{slug}-frontend" / "apps" / "web" / "src" / "config" / "public.ts").read_text()
    assert f"PERSONAL_ACCESS_TOKENS: {{ ENABLED: boolean({{ missingDefault: {starts.lower()} }}) }}" in public


@pytest.mark.parametrize(("answer", "starts"), [("on", "true"), ("off", "false")])
def test_the_social_login_answer_is_where_its_switch_starts(cookies, answer, starts):
    result = cookies.bake(extra_context={**load_context("default"), "social_login": answer})
    assert result.exit_code == 0
    root, slug, prefix = result.project_path, result.context["project_slug"], result.context["config_prefix"]

    config = (root / slug / slug / "config.py").read_text()
    social = config[config.index('"SOCIAL_LOGIN": {') :]
    assert f'"ENABLED": boolean(missing_default={starts.capitalize()})' in social.split("},")[0]
    assert f"__SOCIAL_LOGIN__ENABLED:-{starts}}}" in (root / "docker-compose.yml").read_text()
    assert f"#{prefix}__SOCIAL_LOGIN__ENABLED=\n" in (root / ".env.example").read_text()
    public = (root / f"{slug}-frontend" / "apps" / "web" / "src" / "config" / "public.ts").read_text()
    assert f"ENABLED: boolean({{ missingDefault: {starts} }})," in public[public.index("SOCIAL_LOGIN: {") :]
    mobile = (root / f"{slug}-frontend" / "apps" / "mobile" / "lib" / "socialProviders.ts").read_text()
    assert f"EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED ?? '{starts}'" in mobile


def test_signing_in_only_through_providers_is_refused_with_social_login_off(cookies):
    result = cookies.bake(extra_context={**load_context("default"), "social_login": "off", "social_login_only": True})

    assert result.exit_code != 0


@pytest.mark.parametrize("mode", ["off", "approval", "auto"])
def test_the_oauth_provider_answer_is_where_its_switch_starts(cookies, mode):
    """On from the start needs a key to sign with, so development gets one; off needs none until it's switched on."""
    result = cookies.bake(extra_context={**load_context("default"), "oauth_provider": mode})
    assert result.exit_code == 0
    root, slug, prefix = result.project_path, result.context["project_slug"], result.context["config_prefix"]

    assert f'"MODE": string(missing_default="{mode}")' in (root / slug / slug / "config.py").read_text()
    # The clients ask the server whether apps are on, so no other service is told the mode.
    assert "OAUTH_PROVIDER__MODE" not in (root / "docker-compose.yml").read_text()
    example = (root / ".env.example").read_text()
    if mode == "off":
        assert f"#{prefix}__OAUTH_PROVIDER__SIGNING_KEY=\n" in example
    else:
        (line,) = [line for line in example.splitlines() if line.startswith(f"{prefix}__OAUTH_PROVIDER__SIGNING_KEY=")]
        assert line.startswith(f'{prefix}__OAUTH_PROVIDER__SIGNING_KEY="-----BEGIN PRIVATE KEY-----\\n')
        assert "\n" not in line


@pytest.mark.parametrize(
    ("documents", "enabled", "starts"),
    [("terms-and-privacy", "on", "true"), ("terms-and-privacy", "off", "false"), ("none", "on", "false")],
)
def test_the_legal_documents_answers_are_where_their_switch_starts(cookies, documents, enabled, starts):
    context = {**load_context("default"), "legal_documents": documents, "legal_documents_enabled": enabled}
    result = cookies.bake(extra_context=context)
    assert result.exit_code == 0
    root, slug, prefix = result.project_path, result.context["project_slug"], result.context["config_prefix"]

    settings = (root / slug / slug / "settings.py").read_text()
    public = (root / f"{slug}-frontend" / "apps" / "web" / "src" / "config" / "public.ts").read_text()
    mobile = (root / f"{slug}-frontend" / "apps" / "mobile" / "lib" / "legalDocuments.ts").read_text()
    assert f"LEGAL_DOCUMENTS: {{ ENABLED: boolean({{ missingDefault: {starts} }}) }}" in public
    assert f"EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED ?? '{starts}'" in mobile
    if documents == "none":
        # Nothing chosen: no switch to turn, and off for good.
        assert "LEGAL_DOCUMENTS_ENABLED = False" in settings
        assert "LEGAL_DOCUMENTS__ENABLED" not in (root / ".env.example").read_text()
        assert "LEGAL_DOCUMENTS__ENABLED" not in (root / "docker-compose.yml").read_text()
    else:
        assert "LEGAL_DOCUMENTS_ENABLED = config.LEGAL_DOCUMENTS.ENABLED" in settings
        assert f"#{prefix}__LEGAL_DOCUMENTS__ENABLED=\n" in (root / ".env.example").read_text()
        assert f"__LEGAL_DOCUMENTS__ENABLED:-{starts}}}" in (root / "docker-compose.yml").read_text()


@pytest.mark.parametrize("context_name", ["default", "excluded"])
def test_the_mobile_page_lists_every_value_a_mobile_build_reads(cookies, context_name):
    result = cookies.bake(extra_context={**load_context(context_name), "include_mobile": True})
    assert result.exit_code == 0
    mobile = result.project_path / f"{result.context['project_slug']}-frontend/apps/mobile"
    sources = [
        path for path in mobile.rglob("*.ts*") if not {"__tests__", "properties", "node_modules"} & set(path.parts)
    ]
    read = {name for path in sources for name in re.findall(r"EXPO_PUBLIC_[A-Z_]+", path.read_text())}
    page = (result.project_path / "docs/mobile.md").read_text()
    listed = set(re.findall(r"^\| `(EXPO_PUBLIC_[A-Z_]+)` \|", page, re.MULTILINE))
    assert read and read == listed
