"""The generated project's pages say only what is there: every link, path, setting and page they name exists."""

import re
import shutil
import subprocess
import sys

import pytest
from conftest import CONTEXTS_DIR, load_context


CONTEXTS = sorted(path.stem for path in CONTEXTS_DIR.glob("*.json"))

FENCE = re.compile(r"^( *)```.*?^\1```$", re.MULTILINE | re.DOTALL)
LINK = re.compile(r"\]\((?!https?:)([^)#\s]*)(?:#([^)\s]+))?\)")
HEADING = re.compile(r"^#+ (.+)$", re.MULTILINE)
CODE = re.compile(r"`([^`\n]+)`")
FILE = re.compile(r"^[\w.@()\[\]/+<>*-]*\.(?:py|ts|tsx|mts|js|mjs|json|sh|yml|toml|md|mjml|html|txt|css|po|png|conf)$")
# A path whose name alone would say too little to look for.
FOLDER = re.compile(r"^[\w.@()\[\]+<>*-]+/(?:[\w.@()\[\]+<>*-]+/)*(?:[\w.@()\[\]+<>*-]+)?$")
# Written by a build, by whoever follows the page, or outside the repository.
NOT_IN_A_BAKE = {
    "mutants/",
    "mutants/.recheck.json",
    "results.txt",
    "google-services.json",
    "apps/users/mfa_rules.py",
    "apps/web/src/app/admin/<path>/page.tsx",
    "templates/notifications/report_ready/",
    "docs/<name>.md",
    "/icons/corp.svg",
    "locales/de",
    "locale/<code>/LC_MESSAGES/django.po",
    "locale/<language>/LC_MESSAGES/django.po",
    # The template's, and isik's.
    "cookiecutter.json",
    "docs/django/drf/viewsets/preconditions.md",
    "uv.lock",
}
# What a page may not name once the bake left it out.
LEFT_OUT = {
    "social_login": r"SOCIAL_LOGIN|[Ss]ocial (login|sign)|sign-in provider",
    "phone": r"PHONE__|SMS__|[Pp]hone number|Twilio",
    "personal_access_tokens": r"PERSONAL_ACCESS_TOKENS|[Pp]ersonal access token|pat_|PAUSE_TOKENS",
    "oauth_provider": r"OAUTH_PROVIDER|App approvals",
    "impersonation": r"IMPERSONATION|users:impersonate|[Ss]upport session",
    "invitations": r"INVITATIONS__|[Ii]nvitation|[Jj]oin link",
    "billing": r"BILLING|RevenueCat|billing:|[Ss]tore event|subscription_changed",
    "legal_documents": r"LEGAL_DOCUMENTS|documents:manage|/docs/legal",
    "attachments": r"ATTACHMENTS|RichTextEditor",
    "profile_photo": r"PROFILE_PHOTO|[Pp]rofile photo",
    "data_export": r"DATA_EXPORT|data-export|users:export:user",
    "people_export": r"PEOPLE_EXPORT|people-export|users:export:people",
    "offline": r"OFFLINE__|[Oo]ffline sync|offline\.md",
}


@pytest.fixture(scope="module")
def bake(cookies_session):
    """Each context baked once for the whole module: change a copy, never what this answers."""
    made = {}

    def baked(name):
        if name not in made:
            with pytest.MonkeyPatch.context() as patched:
                patched.setenv("ISIK_TEMPLATE_SKIP_LOCKFILES", "1")
                made[name] = cookies_session.bake(extra_context=load_context(name))
        assert made[name].exit_code == 0, made[name].exception
        return made[name]

    return baked


@pytest.fixture
def copy(bake, tmp_path):
    return shutil.copytree(bake("default").project_path, tmp_path / "copy")


def pages(root):
    return [root / "README.md", root / "SETUP.md", *sorted((root / "docs").glob("*.md"))]


def anchors(text):
    """The names GitHub gives a page's headings."""
    titles = HEADING.findall(FENCE.sub("", text))
    return {re.sub(r"[^\w\- ]", "", title.lower()).replace(" ", "-") for title in titles}


def settings_doc(root, command):
    return subprocess.run(
        [sys.executable, "scripts/settings_doc.py", command], cwd=root, capture_output=True, text=True, check=False
    )


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_the_index_names_every_page_the_bake_kept_and_no_other(bake, context_name):
    docs = bake(context_name).project_path / "docs"

    linked = re.findall(r"^- \[[^\]]+\]\(([\w-]+\.md)\)", (docs / "INDEX.md").read_text(), re.MULTILINE)

    assert sorted(linked) == sorted(path.name for path in docs.glob("*.md") if path.name != "INDEX.md")


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_every_link_leads_to_a_file_and_a_heading_there(bake, context_name):
    broken = []
    for page in pages(bake(context_name).project_path):
        for target, anchor in LINK.findall(FENCE.sub("", page.read_text())):
            found = (page.parent / target).resolve() if target else page
            if not found.exists() or (anchor and anchor not in anchors(found.read_text())):
                broken.append(f"{page.name}: {target}#{anchor}")

    assert broken == []


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_every_repository_path_named_exists(bake, context_name):
    result = bake(context_name)
    root, slug = result.project_path, result.context["project_slug"]
    frontend = root / f"{slug}-frontend"
    # What the pages' paths are relative to: the repository, the backend, the frontend and its apps.
    bases = [root, root / slug, root / slug / slug, frontend]
    bases += [base for app in ("web", "web/src", "mobile") if (base := frontend / "apps" / app).exists()]
    bases += [frontend / "packages", root / slug / "apps/users/api/serializers", frontend / "apps/web/src/legal"]
    folders = {path.name for base in bases for path in base.iterdir() if path.is_dir()}
    names = {path.name for path in root.rglob("*")}
    missing = []
    for page in pages(root):
        for name in CODE.findall(FENCE.sub("", page.read_text())):
            is_path = FILE.match(name) or (FOLDER.match(name) and name.split("/")[0] in folders)
            if not is_path or name in NOT_IN_A_BAKE or name.startswith("/"):
                continue
            if "/" not in name:
                if name not in names:
                    missing.append(f"{page.name}: {name}")
                continue
            # Next's and Expo's own names read as patterns, so only a page's own placeholders are.
            pattern = re.sub(r"<[^>]+>", "*", name.replace("[", "[[]")).rstrip("/")
            if not any(next(base.glob(pattern), None) for base in bases):
                missing.append(f"{page.name}: {name}")

    assert missing == []


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_every_setting_named_is_read_somewhere(bake, context_name):
    result = bake(context_name)
    root, prefix = result.project_path, result.context["config_prefix"]
    setting = re.compile(rf"{prefix}(?:_SERVER)?__[A-Z0-9_]*[A-Z0-9]\b(?!__)")
    sources = [
        root / ".env.example",
        *root.glob("docker-compose*.yml"),
        *(root / "scripts").glob("*.sh"),
    ]
    known = {name for source in sources for name in setting.findall(source.read_text())}

    unknown = {
        f"{page.name}: {name}"
        for page in pages(root)
        for name in setting.findall(page.read_text())
        # A provider's credentials are named for the provider; the legal documents' switch is one to add, where a bake
        # chose none.
        if name not in known and f"{prefix}__OAUTH__" not in name and name != f"{prefix}__LEGAL_DOCUMENTS__ENABLED"
    }

    assert unknown == set()


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_every_management_word_of_the_command_is_one_it_has(bake, context_name):
    result = bake(context_name)
    root, repo = result.project_path, result.context["repo_slug"]
    command = (root / "bin" / repo).read_text()
    words = set(re.findall(r"^  ([\w -]+(?: \| [\w -]+)*)\)", command, re.MULTILINE))
    known = {word.strip() for each in words for word in each.split("|")}

    used = {word for page in pages(root) for word in re.findall(rf"bin/{repo} ([a-z-]+)", page.read_text())}

    assert used and used <= known


@pytest.mark.parametrize("context_name", ["default", "minimal", "excluded"])
def test_no_page_has_a_gap_or_a_line_left_by_what_was_left_out(bake, context_name):
    for page in pages(bake(context_name).project_path):
        # Python asks for two blank lines, so what is fenced is left out.
        text = page.read_text()
        assert "\n\n\n" not in FENCE.sub("```", text), page.name
        assert not re.search(r"[ \t]+$", text, re.MULTILINE), page.name
        assert text.endswith("\n") and not text.startswith("\n"), page.name


def test_no_page_names_a_feature_the_bake_left_out(bake):
    context = load_context("excluded")
    root = bake("excluded").project_path

    named = {
        f"{page.name}: {found.group()}"
        for answer, words in LEFT_OUT.items()
        if context[answer] == "excluded"
        for page in pages(root)
        for found in re.finditer(words, page.read_text())
    }

    assert named == set()


@pytest.mark.parametrize("context_name", CONTEXTS)
def test_the_settings_page_is_fresh_in_every_bake(bake, context_name):
    checked = settings_doc(bake(context_name).project_path, "check")

    assert (checked.returncode, checked.stderr) == (0, "")


def test_a_stale_settings_page_fails_its_check_until_written(copy):
    example = copy / ".env.example"
    example.write_text(example.read_text().replace("# Django SECRET_KEY.", "# Signs the sessions."))

    stale = settings_doc(copy, "check")

    assert stale.returncode == 1
    assert stale.stderr == "docs/settings.md is stale: python scripts/settings_doc.py write\n"
    assert settings_doc(copy, "write").returncode == 0
    assert "  Signs the sessions.\n" in (copy / "docs/settings.md").read_text()
    assert settings_doc(copy, "check").returncode == 0


def test_a_setting_nobody_described_fails_the_check(copy):
    config = copy / "test_project/test_project/config.py"
    config.write_text(config.read_text().replace('"DEBUG": boolean(),', '"DEBUG": boolean(), "OURS": string(),'))

    checked = settings_doc(copy, "check")

    assert checked.returncode == 1
    assert "TEST_PROJECT__OURS" in checked.stderr


def test_the_settings_page_says_what_staff_may_change(bake):
    root = bake("default").project_path
    page = (root / "docs/settings.md").read_text()
    offered = (root / "test_project/apps/users/site_decides.py").read_text()

    # One marked setting for each value the admin's site settings may decide.
    fields = re.findall(r'^        "(\w+)": ', offered[offered.index("def fixed()") :], re.MULTILINE)

    assert len(re.findall(r"^- .*\*\*staff\*\* can change it", page, re.MULTILINE)) == len(fields)
    assert "- `TEST_PROJECT__MFA__REQUIRED`: default `off`; **staff** can change it when it is `site`\n" in page
    assert (
        "- `TEST_PROJECT__ACCOUNTS__DELETION_AFTER_DAYS`: default `14`; **staff** can change it when "
        "`TEST_PROJECT__ACCOUNTS__SELF_DELETION` is `site`\n"
    ) in page


def git(*command, cwd):
    return subprocess.run(
        ["git", "-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false"]
        + ["-c", "core.hooksPath=/dev/null", *command],
        cwd=cwd,
        capture_output=True,
        text=True,
        check=True,
    ).stdout


def test_an_upgrade_brings_the_templates_own_change_and_keeps_the_projects(bake, tmp_path):
    """Against a two-release template of three files, so the script is tested rather than the template."""
    template = tmp_path / "template"
    project = template / "{{cookiecutter.name}}"
    project.mkdir(parents=True)

    def release(version, questions, code, unreleased=""):
        (template / "cookiecutter.json").write_text(questions.replace("{", f'{{"_template_version": "{version}", ', 1))
        (template / "CHANGELOG.md").write_text(f"## [Unreleased]\n\n{unreleased}## [{version}] - 2030-01-01\n\n- It.\n")
        (project / ".template-version").write_text(f"{version}\n")
        (project / ".template-answers.json").write_text('{"name": "{{ cookiecutter.name }}"}\n')
        # Random in every generation, as the real one's key is.
        (project / ".env.example").write_text('X__OAUTH_PROVIDER__SIGNING_KEY="{{ random_ascii_string(12) }}"\n')
        (project / "code.txt").write_text(code)
        (template / "hooks").mkdir(exist_ok=True)
        (template / "hooks/post_gen_project.py").write_text(
            'import subprocess\nsubprocess.run(["git", "init", "-q"], check=True)\n'
        )
        git("add", "--all", cwd=template)
        git("commit", "-m", version, cwd=template)

    git("init", "-q", cwd=template)
    release("1.0.0", '{"name": "", "gone": "x"}', "first\n\nsecond\n\nstill wrong\n")
    # Put right before the next release was begun, so it is part of this one; what comes with a note is not.
    release("1.0.0", '{"name": "", "gone": "x"}', "first\n\nsecond\n\nthird\n")
    release("1.0.0", '{"name": "", "gone": "x"}', "first\n\nsecond\n\nhalf done\n", unreleased="- Next.\n\n")
    release("1.1.0", '{"name": "", "new": ["a", "b"]}', "first\n\nsecond\n\nthe template's third\n")

    ours = tmp_path / "ours"
    (ours / "scripts").mkdir(parents=True)
    script = bake("minimal").project_path / "scripts/template_upgrade.py"
    (ours / "scripts/template_upgrade.py").write_text(script.read_text())
    (ours / ".template-version").write_text("1.0.0\n")
    (ours / ".template-answers.json").write_text('{"name": "ours", "gone": "y"}\n')
    (ours / ".env.example").write_text('X__OAUTH_PROVIDER__SIGNING_KEY="ours"\n')
    (ours / "code.txt").write_text("our first\n\nsecond\n\nthird\n")
    git("init", "-q", cwd=ours)
    git("add", "--all", cwd=ours)
    git("commit", "-m", "Ours", cwd=ours)

    upgraded = subprocess.run(
        [sys.executable, "scripts/template_upgrade.py", "1.1.0", "--template", str(template)],
        cwd=ours,
        capture_output=True,
        text=True,
        check=False,
    )

    assert upgraded.returncode == 0, upgraded.stderr
    assert "git cherry-pick --no-commit refs/template/1.1.0" in upgraded.stdout
    assert git("status", "--porcelain", cwd=ours) == ""
    changed = git("diff", "--name-only", "refs/template/1.0.0", "refs/template/1.1.0", cwd=ours).split()
    assert changed == [".template-version", "code.txt"]
    git("cherry-pick", "--no-commit", "refs/template/1.1.0", cwd=ours)
    assert (ours / "code.txt").read_text() == "our first\n\nsecond\n\nthe template's third\n"
    assert (ours / ".template-version").read_text() == "1.1.0\n"

    missing = subprocess.run(
        [sys.executable, "scripts/template_upgrade.py", "9.9.9", "--template", str(template)],
        cwd=ours,
        capture_output=True,
        text=True,
        check=False,
    )
    assert (missing.returncode, missing.stderr) == (
        1,
        "The template has no release 9.9.9: its CHANGELOG.md lists them.\n",
    )
