import os
import re

import pytest
import yaml
from conftest import load_context


pytestmark = pytest.mark.usefixtures("skip_lockfile_generation")


def _bake(cookies, context_name, **overrides):
    result = cookies.bake(extra_context={**load_context(context_name), **overrides})
    assert result.exit_code == 0, result.exception
    return result


def _documents(project_path, project_slug):
    """Each declared document's slug, and whether it carries the storage disclosure, in order."""
    declarations = (project_path / f"{project_slug}/apps/documents/declarations.py").read_text()
    return [
        (slug, bool(disclosing))
        for slug, disclosing in re.findall(
            r'^    [A-Z_]+ = LegalDocument\("([a-z-]+)".*?(discloses_storage=True)?\)$', declarations, re.M
        )
    ]


def test_the_bake_ends_with_setup_md_s_checklist_and_each_legal_document_to_write(cookies, capfd):
    result = _bake(cookies, "default")
    output = capfd.readouterr().out
    checklist = output[output.index("Before launch - SETUP.md walks through each:") :]
    setup = (result.project_path / "SETUP.md").read_text()
    domain = result.context["domain"]

    steps = [line[len("- [ ] [") : line.index("](")] for line in setup.splitlines() if line.startswith("- [ ] [")]
    assert steps
    for step in steps:
        assert f"  [ ] {step}" in checklist
    for title, slug in [("Terms of Service", "terms-of-service"), ("Privacy Policy", "privacy-policy")]:
        assert (
            f"      [ ] {title}: write and publish it at https://admin.{domain}/documents;"
            f" it is read at https://{domain}/docs/legal/{slug}\n"
        ) in checklist
    # Nothing printed after it: it is the last thing on screen.
    assert output.rstrip().endswith(checklist.rstrip())


@pytest.mark.parametrize(
    ("answer", "documents"),
    [
        ("terms-and-privacy", [("terms-of-service", False), ("privacy-policy", True)]),
        ("terms", [("terms-of-service", False)]),
        ("privacy", [("privacy-policy", True)]),
        ("none", []),
    ],
)
def test_signup_agrees_to_the_legal_documents_the_bake_chose(cookies, answer, documents):
    result = _bake(cookies, "default", legal_documents=answer)

    assert _documents(result.project_path, result.context["project_slug"]) == documents


def test_a_bake_with_no_legal_documents_says_so_in_its_checklist(cookies, capfd):
    _bake(cookies, "minimal")
    output = capfd.readouterr().out

    assert "  [ ] Legal documents - none: signup asks no one to agree to anything" in output
    assert "/docs/legal/" not in output


def test_a_bake_that_left_the_legal_documents_out_says_so_in_its_checklist(cookies, capfd):
    result = _bake(cookies, "excluded")
    output = capfd.readouterr().out
    setup = (result.project_path / "SETUP.md").read_text()

    assert "  [ ] Legal documents - excluded: there is no documents app" in output
    assert "/docs/legal/" not in output
    assert "left the legal documents out" in setup and "documents:manage:legal" not in setup


def test_no_legal_text_or_generator_ships(cookies):
    result = _bake(cookies, "default")
    slug = result.context["project_slug"]

    assert not list((result.project_path / f"{slug}-frontend/apps/web/src/legal").glob("**/*.md"))
    assert not (result.project_path / "scripts/generate-legal.sh").exists()
    assert not any(
        "app-privacy-policy-generator" in path.read_text(errors="ignore") for path in result.project_path.rglob("*.md")
    )


@pytest.mark.parametrize("context_name", ["default", "minimal", "self-tls"])
def test_setup_md_is_linked_from_the_readme_and_covers_every_first_step(cookies, context_name):
    result = _bake(cookies, context_name)
    slug = result.context["project_slug"]
    setup = (result.project_path / "SETUP.md").read_text()

    assert "[SETUP.md](SETUP.md)" in (result.project_path / "README.md").read_text()
    for heading in ["Write `.env`", "first superuser", "DNS and TLS", "Legal documents", "Cookies and consent"]:
        assert heading in setup
    assert "bash scripts/setup.sh" in setup
    if result.context["legal_documents"] != "none":
        assert f"https://admin.{result.context['domain']}/documents" in setup
        assert "documents:manage:legal" in setup
    else:
        assert "told to have no legal documents" in setup
    assert f"{slug}/apps/documents/declarations.py" in setup
    if result.context["legal_documents"] != "none":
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
