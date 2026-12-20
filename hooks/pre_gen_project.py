#!/usr/bin/env python
"""Validates the answers before generation; the checks live in _validate.py, which tests can import."""

import os
import sys
from pathlib import Path


# This runs from a tempfile with the new project as cwd, so neither __file__ nor cwd reaches hooks/. _repo_dir, not
# _template: for gh:/git/zip sources _template is the address as typed, _repo_dir the checkout on disk. Typed as a
# relative path (`cookiecutter .`), it is relative to where cookiecutter started, which PWD still names.
REPO = Path(os.environ.get("PWD", ".")) / {{ cookiecutter._repo_dir|tojson }}
sys.path.insert(0, str(REPO / "hooks"))

from _validate import AnswersInvalid, attachments_note, validate_answers  # noqa: E402


# tojson, so a quote or backslash in an answer can't break this script's syntax.
try:
    validate_answers(
        project_name={{ cookiecutter.project_name|tojson }},
        project_slug={{ cookiecutter.project_slug|tojson }},
        repo_slug={{ cookiecutter.repo_slug|tojson }},
        description={{ cookiecutter.description|tojson }},
        author_name={{ cookiecutter.author_name|tojson }},
        author_email={{ cookiecutter.author_email|tojson }},
        domain={{ cookiecutter.domain|tojson }},
        app_id={{ cookiecutter.app_id|tojson }},
        languages={{ cookiecutter.languages|tojson }},
        icon={{ cookiecutter.icon|tojson }},
        social_login={{ cookiecutter.social_login|tojson }},
        social_login_only={{ cookiecutter.social_login_only in (True, "true", "True", "yes", "y", "1") }},
    )
except AnswersInvalid as error:
    print(f"ERROR: {error}", file=sys.stderr)
    sys.exit(1)

note = attachments_note(
    {{ cookiecutter.attachments|tojson }},
    {{ cookiecutter.__attachments|tojson }},
    {{ cookiecutter.legal_documents|tojson }},
)
if note:
    print(f"NOTE: {note}")
