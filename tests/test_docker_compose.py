import itertools
import json
import os
import re
import shutil
import subprocess

import pytest
from conftest import PAIRWISE, load_context


pytestmark = [
    pytest.mark.skipif(shutil.which("docker") is None, reason="docker not available"),
    # Only `docker compose config`; nothing is built.
    pytest.mark.usefixtures("skip_lockfile_generation"),
]


@pytest.mark.parametrize("context_name", ["default", "self-tls", "minimal"])
def test_docker_compose_config_validates(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    proc = subprocess.run(
        ["docker", "compose", "config", "--quiet"],
        cwd=result.project_path,
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stderr


def test_docker_compose_config_validates_with_the_local_https_override(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    proc = subprocess.run(
        ["docker", "compose", "-f", "docker-compose.yml", "-f", "docker-compose.dev-tls.yml", "config"],
        cwd=result.project_path,
        capture_output=True,
        text=True,
    )
    assert proc.returncode == 0, proc.stderr
    assert 'published: "443"' in proc.stdout


def _services(project_path, *args):
    shutil.copy(project_path / ".env.example", project_path / ".env")
    proc = subprocess.run(
        ["docker", "compose", *args, "config", "--format", "json"],
        cwd=project_path,
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)["services"]


def _profiles(env_example):
    """The bundled services .env.example turns on."""
    line = next(line for line in env_example.splitlines() if line.startswith("COMPOSE_PROFILES="))
    return [profile for profile in line.split("=", 1)[1].split(",") if profile]


def test_bundled_garage_is_the_storage_the_backend_waits_for(cookies):
    """The app holds no s3:CreateBucket, so storage is healthy only once it has made the key and bucket."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    services = _services(result.project_path)
    storage = services["storage"]
    prefix = result.context["config_prefix"]
    env_example = (result.project_path / ".env.example").read_text()

    assert "dxflrs/garage:" in (result.project_path / "storage" / "Dockerfile").read_text()
    assert (result.project_path / "storage" / "entrypoint.sh").stat().st_mode & 0o111
    assert storage["environment"]["BUCKET_NAME"] == "test-project"
    assert storage["environment"]["REGION_NAME"] == "us-east-1"
    assert [volume["target"] for volume in storage["volumes"]] == ["/var/lib/garage"]
    assert [port["host_ip"] for port in storage["ports"]] == ["127.0.0.1"]
    assert "/tmp/ready" in " ".join(storage["healthcheck"]["test"])
    assert storage["profiles"] == ["local-storage"]
    assert services["backend"]["depends_on"]["storage"]["condition"] == "service_healthy"
    assert services["backend"]["depends_on"]["storage"]["required"] is False
    assert "local-storage" in _profiles(env_example)
    assert f"\n{prefix}__STORAGE__ENDPOINT_URL=http://storage:3900\n" in env_example


def test_an_external_provider_runs_garage_only_under_the_local_storage_profile(cookies):
    result = cookies.bake(extra_context=load_context("self-tls"))
    assert result.exit_code == 0
    env_example = (result.project_path / ".env.example").read_text()

    assert "local-storage" in _profiles(env_example)
    assert _services(result.project_path)["storage"]["profiles"] == ["local-storage"]
    deployed = _services(result.project_path, "--env-file", "/dev/null")
    assert "storage" not in deployed
    assert deployed["backend"]["depends_on"]["storage"]["required"] is False


def test_disk_storage_runs_no_storage_service_and_mounts_a_media_volume(cookies):
    result = cookies.bake(extra_context=load_context("minimal"))
    assert result.exit_code == 0

    services = _services(result.project_path)
    env_example = (result.project_path / ".env.example").read_text()
    # Garage stays defined for the tests and for switching, but off its profile it doesn't run.
    assert "storage" not in services
    assert "local-storage" not in _profiles(env_example)
    assert (result.project_path / "storage" / "Dockerfile").exists()
    assert {volume["target"] for volume in services["backend"]["volumes"]} >= {"/media"}
    assert f"\n#{result.context['config_prefix']}__STORAGE__BACKEND=disk\n" in env_example
    media = [volume for volume in services["server"]["volumes"] if volume["target"] == "/media"]
    assert [(volume["source"], volume["read_only"]) for volume in media] == [("media", True)]


@pytest.mark.parametrize("location", ["location /internal/media/ {", "location = /internal/storage/ {"])
def test_nginx_sends_stored_files_only_from_an_internal_location_on_the_backend_hosts(cookies, location):
    """serve_file() answers with an X-Accel-Redirect; these are the locations it names, one per backend."""
    result = cookies.bake(extra_context=load_context("minimal"))
    assert result.exit_code == 0
    nginx = (result.project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()

    # The backend's server block in each TLS mode's section.
    blocks = [block for block in nginx.split("server {") if "proxy_pass http://backend_api;" in block]
    assert len(blocks) == 2
    for block in blocks:
        found = block.split(location, 1)[1].split("}", 1)[0]
        assert "internal;" in found
        assert "add_header Content-Security-Policy \"default-src 'none'; sandbox\" always;" in found
        assert "add_header X-Content-Type-Options nosniff always;" in found
    assert nginx.count(location) == 2


@pytest.mark.parametrize("context_name", ["default", "self-tls", "minimal"])
def test_nginx_hands_back_the_request_id_from_every_block_that_sets_headers(cookies, context_name):
    """A block with its own add_header inherits none from above, so one without the id would drop it."""
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0
    nginx = (result.project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()
    # envsubst's ${...} aren't blocks.
    text = re.sub(r"\$\{\w+\}", "VAR", nginx)

    header_blocks = 0
    while innermost := list(re.finditer(r"\{([^{}]*)\}", text)):
        for block in innermost:
            if "add_header" in block[1]:
                header_blocks += 1
                assert "add_header X-Request-ID $request_id always;" in block[1], block[1]
        text = re.sub(r"\{[^{}]*\}", "", text)
    assert header_blocks >= 4
    upstreams = nginx.count("proxy_pass http://frontend_app;") + nginx.count("proxy_pass http://backend_api;")
    assert nginx.count("proxy_set_header X-Request-ID $request_id;") == upstreams


@pytest.mark.parametrize("context_name", ["default", "self-tls", "minimal"])
def test_nginx_is_on_a_network_docker_publishes_ports_from(cookies, context_name):
    """Docker publishes nothing for a container whose every network is `internal`."""
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    server = _services(result.project_path)["server"]
    assert set(server["networks"]) == {"internal", "external"}
    assert server["ports"]


@pytest.mark.parametrize("context_name", ["default", "minimal", "disk-redis"])
def test_every_container_a_deploy_runs_reports_its_health(cookies, context_name):
    """What Coolify and the like show: a container with no healthcheck is never more than "running"."""
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    services = _services(result.project_path)
    assert {name for name, service in services.items() if "healthcheck" not in service} == set()
    assert "/tmp/beat-heartbeat" in " ".join(services["scheduler"]["healthcheck"]["test"])


# The folders these images declare as volumes. Left unmounted, Docker makes an unnamed one for each new container,
# which `docker compose down -v` misses once the container was ever replaced.
DECLARED_VOLUMES = {
    "broker": "/var/lib/rabbitmq",
    "database": "/var/lib/postgresql",
    "cache": "/data",
    "certbot": "/var/lib/letsencrypt",
    "authentik-postgres": "/var/lib/postgresql/data",
    "authentik-redis": "/data",
}


@pytest.mark.parametrize("context_name", ["default", "self-tls", "minimal", "disk-redis"])
def test_no_service_leaves_an_unnamed_volume(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    files = [
        "docker-compose.yml",
        "docker-compose.self-tls.yml",
        "e2e/docker-compose.e2e.yml",
        "e2e/docker-compose.authentik-for-e2e.yml",
    ]
    here = [part for name in files if (result.project_path / name).exists() for part in ("-f", name)]
    services = _services(result.project_path, *here, "--profile", "*")

    assert {"broker", "database"} <= services.keys()
    for name in DECLARED_VOLUMES.keys() & services.keys():
        mounted = [volume["target"] for volume in services[name].get("volumes", []) if volume.get("source")]
        assert DECLARED_VOLUMES[name] in [*mounted, *services[name].get("tmpfs", [])], name


def test_the_broker_finds_its_queues_again_in_a_new_container(cookies):
    broker = _services(cookies.bake(extra_context=load_context("default")).project_path)["broker"]
    assert broker["hostname"] == "broker"
    assert [(volume["type"], volume["target"]) for volume in broker["volumes"]] == [("volume", "/var/lib/rabbitmq")]


@pytest.mark.parametrize("context_name", ["default", "self-tls", "minimal"])
def test_every_project_runs_a_broker_a_worker_and_beat(cookies, context_name):
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    services = _services(result.project_path)
    assert {"broker", "worker", "scheduler"} <= set(services)
    assert "broker" in services["backend"]["depends_on"]
    assert (result.project_path / "broker").exists()
    assert "BROKER__" in (result.project_path / ".env.example").read_text()
    assert not (result.project_path / result.context["project_slug"] / "uwsgi.ini").read_text().count("cron2")


def test_pairwise_meets_every_answer_with_every_other():
    answers = list(zip(*PAIRWISE, strict=True))
    for first, second in itertools.combinations(range(len(answers)), 2):
        wanted = set(itertools.product(set(answers[first]), set(answers[second])))
        assert {(row[first], row[second]) for row in PAIRWISE} == wanted
    assert [set(column) for column in answers] == [
        {"garage", "s3", "disk"},
        {"external", "self"},
        {"redis", "database"},
        {"excluded", "staff", "users"},
    ]


@pytest.mark.parametrize(("storage", "tls_termination", "cache", "webhooks"), PAIRWISE)
def test_every_pair_of_answers_bakes_a_stack_that_holds_together(cookies, storage, tls_termination, cache, webhooks):
    """Config only: the answers that run code are tested for real by test_backend.py's contexts."""
    answers = {
        "storage": storage,
        "tls_termination": tls_termination,
        "cache": cache,
        "webhooks": webhooks,
    }
    result = cookies.bake(extra_context={**load_context("default"), **answers})
    assert result.exit_code == 0
    project_path = result.project_path

    services = _services(project_path)
    e2e = subprocess.run(
        ["docker", "compose", "config", "--quiet"], cwd=project_path / "e2e", capture_output=True, text=True
    )
    assert e2e.returncode == 0, e2e.stderr
    assert {"broker", "worker", "scheduler"} <= set(services)
    # Garage runs only under its profile, which .env.example turns on when a bucket is the default.
    assert ("storage" in services) == (storage != "disk")
    assert ("certbot" in services) == (tls_termination == "self")
    # Redis runs only under its profile, which .env.example turns on when it is the default.
    assert ("cache" in services) == (cache == "redis")
    assert ("redis" in _profiles((project_path / ".env.example").read_text())) == (cache == "redis")
    if "cache" in services["backend"]["depends_on"]:
        assert services["backend"]["depends_on"]["cache"]["required"] is False
    # Makes nothing while the cache is Redis, so it always runs: switching needs no rebuild.
    entrypoint = (project_path / result.context["project_slug"] / "entrypoint.sh").read_text()
    assert "createcachetable" in entrypoint
    nginx = (project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()
    # Both, so STORAGE__BACKEND can pick either.
    assert "/internal/media/" in nginx
    assert "/internal/storage/" in nginx


def test_frontend_suites_run_in_the_dockerfile_tester_stage_only_on_request(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    def services(*profile):
        proc = subprocess.run(
            ["docker", "compose", *profile, "config", "--format", "json"],
            cwd=result.project_path,
            capture_output=True,
            text=True,
            check=True,
        )
        return json.loads(proc.stdout)["services"]

    # Profiled, so a plain `docker compose up` never starts a one-shot test run.
    assert "frontend-test" not in services()
    frontend_test = services("--profile", "test")["frontend-test"]
    assert frontend_test["build"]["target"] == "tester"
    assert frontend_test["build"]["dockerfile"] == "apps/web/Dockerfile"
    assert {volume["target"] for volume in frontend_test["volumes"]} >= {"/repo", "/repo/node_modules"}


def test_compose_project_name_prefixes_every_resource(cookies):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    proc = subprocess.run(
        ["docker", "compose", "config"],
        cwd=result.project_path,
        capture_output=True,
        text=True,
        check=True,
    )
    repo_slug = result.context["repo_slug"]
    assert f"name: {repo_slug}" in proc.stdout
    for resource in ("_internal", "_external", "_postgres_data"):
        assert f"{repo_slug}{resource}" in proc.stdout


def test_e2e_stack_adds_a_self_signed_https_listener_for_passkeys(cookies):
    """WebAuthn needs a secure context; the frontend's server-side fetches must trust the certificate too."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    proc = subprocess.run(
        ["docker", "compose", "config", "--format", "json"],
        cwd=result.project_path / "e2e",
        capture_output=True,
        text=True,
        check=True,
    )
    services = json.loads(proc.stdout)["services"]
    server = services["server"]
    assert "/etc/nginx/extra-listen/tls.conf" in [volume["target"] for volume in server["volumes"]]
    assert server["depends_on"]["e2e-certs"]["condition"] == "service_completed_successfully"
    assert services["frontend"]["environment"]["NODE_EXTRA_CA_CERTS"] == "/certs/cert.pem"
    nginx = (result.project_path / f"{result.context['project_slug']}-server" / "template.nginx.conf").read_text()
    assert nginx.count("include /etc/nginx/extra-listen/*.conf;") == 2


@pytest.mark.parametrize("context_name", ["default", "self-tls"])
def test_only_the_backend_services_receive_the_backends_secrets(cookies, context_name):
    """The public Node process, nginx, Postgres and RabbitMQ get what they read, never the whole .env."""
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0

    proc = subprocess.run(
        ["docker", "compose", "config", "--format", "json"],
        cwd=result.project_path,
        capture_output=True,
        text=True,
        check=True,
    )
    services = json.loads(proc.stdout)["services"]
    prefix = result.context["config_prefix"]
    secrets = {f"{prefix}__SECRET_KEY", f"{prefix}__CREDENTIAL_KEY", f"{prefix}__SETUP__SUPERUSER__PASSWORD"}
    for name in {"frontend", "server", "database", "broker", "storage", "cache"} & set(services):
        assert "env_file" not in services[name], name
        assert not secrets & set(services[name].get("environment", {})), name
    assert services["frontend"]["environment"][f"{prefix}__DOMAIN"] == result.context["domain"]
    assert services["server"]["environment"] == {
        f"{prefix}__DOMAIN": result.context["domain"],
        # The one secret nginx holds: it checks the frontend's fetches with it.
        f"{prefix}__FRONTEND_KEY": "local-insecure-frontend-key-change-in-real-deployments",
        # The overlay, when .env's COMPOSE_FILE names it, says nginx terminates TLS.
        f"{prefix}__TLS__TERMINATION": "self" if context_name == "self-tls" else "external",
        # Behind a load balancer, nginx alone in front for local development, as .env.example sets; unset when
        # nginx terminates TLS, where entrypoint.sh counts nginx alone.
        f"{prefix}__TRUSTED_PROXY_COUNT": "" if context_name == "self-tls" else "1",
        f"{prefix}__RATE_LIMITS__ENABLED": "true",
        f"{prefix}__RATE_LIMITS__REQUESTS_PER_SECOND": "20",
        # The published ports, so a link nginx passes on keeps the browser's port.
        f"{prefix}__HTTP_PORT": "80",
        f"{prefix}__HTTPS_PORT": "443",
    }
    assert (
        services["frontend"]["environment"][f"{prefix}_SERVER__FRONTEND_KEY"]
        == (services["server"]["environment"][f"{prefix}__FRONTEND_KEY"])
    )
    for name in {"backend", "worker", "scheduler"} & set(services):
        assert f"{prefix}__SECRET_KEY" in services[name]["environment"], name


def test_e2e_tls_proxy_override_fronts_every_name_the_browser_uses(cookies):
    """External mode: dnsmasq sends the browser to a TLS-terminating proxy in front of nginx."""
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0
    e2e_path = result.project_path / "e2e"
    compose_file = next(
        line.removeprefix("COMPOSE_FILE=")
        for line in (e2e_path / ".env").read_text().splitlines()
        if line.startswith("COMPOSE_FILE=")
    )

    proc = subprocess.run(
        ["docker", "compose", "config", "--format", "json"],
        cwd=e2e_path,
        env={**os.environ, "COMPOSE_FILE": f"{compose_file}:docker-compose.tls-proxy-for-e2e.yml"},
        capture_output=True,
        text=True,
        check=True,
    )
    services = json.loads(proc.stdout)["services"]
    proxy_ip = services["tls-proxy"]["networks"]["internal"]["ipv4_address"]
    assert f"--address=/{result.context['domain']}/{proxy_ip}" in services["dns"]["command"]
    assert services["tls-proxy"]["depends_on"]["server"]["condition"] == "service_healthy"
    assert "proxy_set_header X-Forwarded-Proto $scheme;" in (e2e_path / "tls-proxy.conf").read_text()


def test_every_project_keeps_the_tls_proxy_its_e2e_stack_runs_behind(cookies):
    """The e2e stack runs nginx behind a load balancer whichever way the project deploys."""
    result = cookies.bake(extra_context=load_context("self-tls"))
    assert result.exit_code == 0

    assert (result.project_path / "e2e" / "docker-compose.tls-proxy-for-e2e.yml").exists()
    assert (result.project_path / "e2e" / "tls-proxy.conf").exists()
    assert "tls-proxy" in (result.project_path / ".github" / "workflows" / "ci.yml").read_text()


@pytest.mark.parametrize(("bind", "host_ip"), [(None, "127.0.0.1"), ("10.0.0.5", "10.0.0.5")])
def test_external_tls_nginx_binds_to_loopback_unless_told_otherwise(cookies, bind, host_ip):
    result = cookies.bake(extra_context=load_context("default"))
    assert result.exit_code == 0

    env = {key: value for key, value in os.environ.items() if not key.endswith("__HTTP_BIND")}
    if bind is not None:
        env[f"{result.context['config_prefix']}__HTTP_BIND"] = bind
    proc = subprocess.run(
        ["docker", "compose", "config", "--format", "json"],
        cwd=result.project_path,
        capture_output=True,
        text=True,
        check=True,
        env=env,
    )
    server = json.loads(proc.stdout)["services"]["server"]
    assert [(port["host_ip"], port["published"]) for port in server["ports"]] == [(host_ip, "80")]


def _server_config_keys(server_ts):
    """The variables the web server's config reads: each key path under config({...}), joined by __."""
    body = server_ts[server_ts.index("config(\n") :]
    body = body[body.index("{") :]
    keys, path, depth = [], [], 0
    for match in re.finditer(r"([A-Z][A-Z0-9_]*):\s*(\{)?|(\{)|(\})", body):
        name, opens, brace, closes = match.groups()
        if name and opens:
            path.append(name)
            depth += 1
        elif name:
            keys.append("__".join([*path, name]))
        elif brace:
            depth += 1
        elif closes:
            depth -= 1
            if depth == 0:
                break
            if path and depth == len(path):
                path.pop()
    return keys


@pytest.mark.parametrize("context_name", ["default", "self-tls"])
def test_compose_passes_every_setting_the_web_server_reads(cookies, context_name):
    """A key missing here reads its default forever, silently: how a deployment's app links once came back empty."""
    result = cookies.bake(extra_context=load_context(context_name))
    assert result.exit_code == 0
    slug, prefix = result.context["project_slug"], result.context["config_prefix"]
    server_ts = (result.project_path / f"{slug}-frontend/apps/web/src/config/server.ts").read_text()
    keys = _server_config_keys(server_ts)
    assert {"SENTRY__DSN", "FRONTEND_KEY", "TLS__TERMINATION"} <= set(keys)

    passed = set(_services(result.project_path)["frontend"]["environment"])
    passed |= set(
        _services(result.project_path, "-f", "docker-compose.yml", "-f", "docker-compose.self-tls.yml")["frontend"][
            "environment"
        ]
    )
    assert {f"{prefix}_SERVER__{key}" for key in keys} <= passed
