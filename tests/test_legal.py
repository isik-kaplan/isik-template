import json
import os

import pytest
import yaml
from conftest import load_context


pytestmark = pytest.mark.usefixtures("skip_lockfile_generation")


def _bake(cookies, context_name, **overrides):
    result = cookies.bake(extra_context={**load_context(context_name), **overrides})
    assert result.exit_code == 0, result.exception
    return result


def _slugs(project_path, project_slug):
    definition = project_path / f"{project_slug}-frontend/apps/web/src/legal/documents.json"
    return [document["slug"] for document in json.loads(definition.read_text())["documents"]]


def test_the_bake_ends_with_every_legal_document_to_publish_and_where(cookies, capfd):
    result = _bake(cookies, "default")
    output = capfd.readouterr().out
    checklist = output[output.index("Before launch, write and publish the legal documents") :]

    for document in _slugs(result.project_path, result.context["project_slug"]):
        assert f"  [ ] {document}\n" in checklist
    assert f"https://admin.{result.context['domain']}/documents" in checklist
    assert "A text in tr is optional" in checklist
    assert "bash scripts/generate-legal.sh" in checklist
    assert "SETUP.md" in checklist
    # Nothing printed after it: it is the last thing on screen.
    assert output.rstrip().endswith(checklist.rstrip())


def _documents(project_path, project_slug):
    definition = project_path / f"{project_slug}-frontend/apps/web/src/legal/documents.json"
    return json.loads(definition.read_text())["documents"]


def test_an_english_only_bake_lists_no_translations(cookies, capfd):
    _bake(cookies, "default", languages="en")
    output = capfd.readouterr().out

    assert "is optional" not in output
    assert "  [ ] privacy-policy\n" in output


def test_by_default_signup_agrees_to_the_terms_and_the_privacy_policy_under_legal(cookies):
    result = _bake(cookies, "default")

    assert _documents(result.project_path, result.context["project_slug"]) == [
        {"slug": "terms-of-service", "path": "/legal/terms-of-service"},
        {"slug": "privacy-policy", "path": "/legal/privacy-policy", "disclosesStorage": True},
    ]


def test_a_bake_with_no_legal_documents_lists_none_and_asks_for_none(cookies, capfd):
    result = _bake(cookies, "minimal")
    output = capfd.readouterr().out

    assert _documents(result.project_path, result.context["project_slug"]) == []
    assert "Before launch, add the legal documents" not in output
    assert output.rstrip().endswith(
        "No legal documents: signup asks no one to agree to any. Add one to src/legal/documents.json later."
    )


def test_a_bake_keeps_only_the_documents_it_was_given_urls_for_at_their_paths(cookies):
    result = _bake(cookies, "disk-self-tls")

    assert _documents(result.project_path, result.context["project_slug"]) == [
        {"slug": "privacy-policy", "path": "/privacy", "disclosesStorage": True},
    ]


def test_a_bake_refuses_a_legal_url_off_its_domain(cookies):
    result = cookies.bake(
        extra_context={**load_context("default"), "terms_of_service_url": "https://elsewhere.test/terms"}
    )

    assert result.exit_code != 0


@pytest.mark.parametrize("context_name", ["default", "minimal", "self-tls"])
def test_setup_md_is_linked_from_the_readme_and_covers_every_first_step(cookies, context_name):
    result = _bake(cookies, context_name)
    slug = result.context["project_slug"]
    setup = (result.project_path / "SETUP.md").read_text()

    assert "[SETUP.md](SETUP.md)" in (result.project_path / "README.md").read_text()
    for heading in ["Write `.env`", "first superuser", "DNS and TLS", "Legal documents", "Cookies and consent"]:
        assert heading in setup
    assert "bash scripts/setup.sh" in setup
    if result.context["legal_documents"]:
        assert f"https://admin.{result.context['domain']}/documents" in setup
        assert "documents:manage:legal" in setup
    else:
        assert "told to have no legal documents" in setup
    assert f"{slug}-frontend/apps/web/src/legal/documents.json" in setup
    if result.context["legal_documents"]:
        assert "https://github.com/nisrulz/app-privacy-policy-generator" in setup
        assert "AGPL-3.0" in setup
        assert "reviewed by someone" in setup
    assert all(len(line) <= 120 for line in setup.splitlines()), "SETUP.md keeps to the 120-column limit"


def test_setup_md_follows_the_answers_that_change_what_there_is_to_set_up(cookies):
    default = (_bake(cookies, "default").project_path / "SETUP.md").read_text()
    bare = (_bake(cookies, "minimal").project_path / "SETUP.md").read_text()
    self_tls = (_bake(cookies, "self-tls").project_path / "SETUP.md").read_text()

    # Social login is configured at runtime, so every project gets the same walkthrough.
    assert "TEST_PROJECT__SOCIAL_LOGIN__PROVIDERS" in default
    assert "MINIMAL_PROJECT__SOCIAL_LOGIN__PROVIDERS" in bare
    assert "/v0/provider-callback/oidc/<issuer>/login/callback/" in bare
    assert "## 9. Translations" in default and "Translations" not in bare
    assert "## 10. The mobile app" in default and "mobile app" not in bare
    # Who terminates TLS is a setting, so both ways are set up in every project.
    for setup in (default, self_tls):
        assert "**nginx terminates it.**" in setup and "certbot" in setup
        assert "**A load balancer terminates it.**" in setup


def test_the_legal_generator_is_an_opt_in_script_that_never_vendors_the_generator(cookies):
    result = _bake(cookies, "default")
    script = result.project_path / "scripts/generate-legal.sh"

    assert os.access(script, os.X_OK)
    text = script.read_text()
    assert "GENERATOR_COMMIT=" in text
    assert '"platforms": ["Web", "Android", "iOS"]' in text
    # Fetched at run time into a temporary directory, never committed.
    assert not any("app-privacy-policy-generator" in path.name for path in result.project_path.rglob("*"))


def test_the_rich_text_schema_is_kept_by_a_pre_commit_hook_ci_runs(cookies):
    result = _bake(cookies, "default")
    slug = result.context["project_slug"]

    config = yaml.safe_load((result.project_path / ".pre-commit-config.yaml").read_text())
    hooks = {hook["id"]: hook for repo in config["repos"] for hook in repo["hooks"]}
    assert hooks["richtext-schema"]["entry"] == "scripts/pre-commit/richtext_schema.sh"
    assert f"{slug}-frontend/apps/web/src/lib/richTextExtensions" in hooks["richtext-schema"]["files"]
    assert "legal-version" not in hooks
    assert os.access(result.project_path / "scripts/pre-commit/richtext_schema.sh", os.X_OK)
    ci = yaml.safe_load((result.project_path / ".github/workflows/ci.yml").read_text())
    (pre_commit,) = [step for step in ci["jobs"]["lint"]["steps"] if step.get("name") == "Run pre-commit"]
    assert "richtext-schema" not in pre_commit["env"]["SKIP"].split(",")
