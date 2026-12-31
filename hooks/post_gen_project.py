#!/usr/bin/env python
"""Post-generation setup."""

import json
import os
import shutil
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path


PROJECT_NAME = {{cookiecutter.project_name | tojson}}
PROJECT_SLUG = {{cookiecutter.project_slug | tojson}}
DOMAIN = {{cookiecutter.domain | tojson}}
# Validated in _validate.py: empty, or an absolute path to a square PNG.
ICON = {{cookiecutter.icon | tojson}}
INCLUDE_MOBILE = {{cookiecutter.include_mobile}}
WEBHOOKS = {{cookiecutter.webhooks | tojson}}
PHONE = {{cookiecutter.phone | tojson}}
OAUTH_PROVIDER = {{cookiecutter.oauth_provider | tojson}}
PERSONAL_ACCESS_TOKENS = {{cookiecutter.personal_access_tokens | tojson}}
IMPERSONATION = {{cookiecutter.impersonation | tojson}}
INVITATIONS = {{cookiecutter.invitations | tojson}}
BILLING = {{cookiecutter.billing | tojson}}
# What the bake used, which legal documents may have raised from what was asked: see cookiecutter.json.
ATTACHMENTS = {{cookiecutter.__attachments | tojson}}
PROFILE_PHOTO = {{cookiecutter.profile_photo | tojson}}
OFFLINE = {{cookiecutter.offline | tojson}}
DATA_EXPORT = {{cookiecutter.data_export | tojson}}
PEOPLE_EXPORT = {{cookiecutter.people_export | tojson}}
SOCIAL_LOGIN = {{cookiecutter.social_login | tojson}}
CONFIG_PREFIX = {{cookiecutter.config_prefix | tojson}}
# Which legal documents signing up agrees to, by the answer that chose them, each with its title.
LEGAL_TITLES = {"terms-of-service": "Terms of Service", "privacy-policy": "Privacy Policy"}
LEGAL_CHOICES = {
    "terms-and-privacy": ["terms-of-service", "privacy-policy"],
    "terms": ["terms-of-service"],
    "privacy": ["privacy-policy"],
    "none": [],
    "excluded": [],
}
LEGAL_DOCUMENTS = {{cookiecutter.legal_documents | tojson}}
LEGAL_SLUGS = LEGAL_CHOICES[LEGAL_DOCUMENTS]


AUTHOR_NAME = {{cookiecutter.author_name | tojson}}
AUTHOR_EMAIL = {{cookiecutter.author_email | tojson}}
# "en" first, always (validated in _validate.py).
LANGUAGES = [code.strip() for code in {{cookiecutter.languages | tojson}}.split(",") if code.strip()]
EXTRA_LANGUAGES = LANGUAGES[1:]

WEB_SRC = Path(f"{PROJECT_SLUG}-frontend/apps/web/src")
LEGAL = WEB_SRC / "legal"
MOBILE_LIB = Path(f"{PROJECT_SLUG}-frontend/apps/mobile/lib")
# This file is a Jinja template, so an f-string's doubled-brace escape would be eaten by Jinja.
OPEN_BRACE, CLOSE_BRACE = "{", "}"

GENERATED_FILE_NOTICE = (
    '// Generated at bake time from cookiecutter\'s own "languages" answer (see\n'
    "// hooks/post_gen_project.py) - edit the source there, not this file, to change its shape.\n"
    "// Editing the locale json files themselves (the actual translations) is fine.\n\n"
)


def _po_header(language: str) -> str:
    year = datetime.now(tz=UTC).year
    return f"""# {PROJECT_NAME} translations.
# Copyright (C) {year} {AUTHOR_NAME}
# {AUTHOR_NAME} <{AUTHOR_EMAIL}>, {year}.
#
msgid ""
msgstr ""
"Project-Id-Version: {PROJECT_NAME}\\n"
"Report-Msgid-Bugs-To: \\n"
"PO-Revision-Date: YEAR-MO-DA HO:MI+ZONE\\n"
"Last-Translator: FULL NAME <EMAIL@ADDRESS>\\n"
"Language-Team: LANGUAGE <LL@li.org>\\n"
"Language: {language}\\n"
"MIME-Version: 1.0\\n"
"Content-Type: text/plain; charset=UTF-8\\n"
"Content-Transfer-Encoding: 8bit\\n"
"Plural-Forms: nplurals=2; plural=(n != 1);\\n"
"""


def _blank_json_values(source: dict) -> dict:
    return {key: "" for key in source}


def _identifier(namespace: str, language: str) -> str:
    return namespace + "".join(part.capitalize() for part in language.split("-"))


def _const_array(name: str, items: list[str]) -> str:
    quoted = ", ".join(f"'{item}'" for item in items)
    one_line = f"export const {name} = [{quoted}] as const"
    if len(one_line) <= 120:
        return one_line
    body = "".join(f"  '{item}',\n" for item in items)
    return f"export const {name} = [\n{body}] as const"


def scaffold_translation_files() -> list[Path]:
    """One empty catalog per extra language, for a human to translate."""
    written = []
    web_namespaces = sorted(path.stem for path in (WEB_SRC / "locales" / "en").glob("*.json"))

    for language in EXTRA_LANGUAGES:
        po_path = Path(PROJECT_SLUG) / "locale" / language / "LC_MESSAGES" / "django.po"
        po_path.parent.mkdir(parents=True, exist_ok=True)
        po_path.write_text(_po_header(language))
        written.append(po_path)

        for namespace in web_namespaces:
            en_path = WEB_SRC / "locales" / "en" / f"{namespace}.json"
            out_path = WEB_SRC / "locales" / language / f"{namespace}.json"
            out_path.parent.mkdir(parents=True, exist_ok=True)
            out_path.write_text(json.dumps(_blank_json_values(json.loads(en_path.read_text())), indent=2) + "\n")
            written.append(out_path)

        if INCLUDE_MOBILE:
            en_path = MOBILE_LIB / "locales" / "en.json"
            out_path = MOBILE_LIB / "locales" / f"{language}.json"
            out_path.write_text(json.dumps(_blank_json_values(json.loads(en_path.read_text())), indent=2) + "\n")
            written.append(out_path)

    return written, web_namespaces


def regenerate_web_i18n_config(web_namespaces: list[str]) -> None:
    """The checked-in i18n/config.ts only knows English."""
    import_lines = [
        f"import {_identifier(namespace, language)} from '../locales/{language}/{namespace}.json'"
        for language in sorted(LANGUAGES)
        for namespace in web_namespaces
    ]

    resource_blocks = []
    for language in LANGUAGES:
        entries = "\n".join(f"    {namespace}: {_identifier(namespace, language)}," for namespace in web_namespaces)
        resource_blocks.append(f"  {language}: {OPEN_BRACE}\n{entries}\n  {CLOSE_BRACE},")

    content = (
        "\n".join(import_lines)
        + "\n"
        + "import type { InitOptions, TFunction } from 'i18next'\n\n"
        + GENERATED_FILE_NOTICE
        + _const_array("languages", LANGUAGES)
        + "\n"
        + _const_array("namespaces", web_namespaces)
        + "\n\n"
        + "export type Language = (typeof languages)[number]\n"
        + "export type Namespace = (typeof namespaces)[number]\n\n"
        + "export const resources = {\n"
        + "\n".join(resource_blocks)
        + "\n} as const\n\n"
        + "export function getConfig(ns?: Namespace[], lng: Language = 'en'): InitOptions {\n"
        + "  return {\n"
        + "    fallbackLng: 'en',\n"
        + "    // A string left blank is not translated yet: English shows, or the key without English.\n"
        + "    returnEmptyString: false,\n"
        + "    lng,\n"
        + "    ns: ns ?? namespaces,\n"
        + "    resources,\n"
        + "    // i18next escapes interpolated values by default, which React then renders literally.\n"
        + "    interpolation: { escapeValue: false },\n"
        + "  }\n"
        + "}\n\n"
        + "// What a function handed `t` should take - see i18next.d.ts for what makes its keys checked.\n"
        + "export type Translate = TFunction<Namespace[]>\n"
    )
    (WEB_SRC / "i18n" / "config.ts").write_text(content)


def regenerate_mobile_i18n() -> None:
    """The checked-in lib/i18n.ts only knows English."""
    import_lines = [
        f"import {_identifier('translation', language)} from './locales/{language}.json'"
        for language in sorted(LANGUAGES)
    ]
    resources_entries = "\n".join(
        f"    {language}: {OPEN_BRACE} translation: {_identifier('translation', language)} {CLOSE_BRACE},"
        for language in LANGUAGES
    )

    content = (
        "\n".join(import_lines)
        + "\n"
        + "import * as Localization from 'expo-localization'\n"
        + "import i18next from 'i18next'\n"
        + "import { initReactI18next, useTranslation } from 'react-i18next'\n\n"
        + GENERATED_FILE_NOTICE
        + _const_array("SUPPORTED_LANGUAGES", LANGUAGES)
        + "\n"
        + "type Language = (typeof SUPPORTED_LANGUAGES)[number]\n\n"
        + "// What the server offers of what ships: every one until it answers.\n"
        + "let offered: readonly Language[] = SUPPORTED_LANGUAGES\n\n"
        + "function isSupported(code: string): code is Language {\n"
        + "  return (offered as readonly string[]).includes(code)\n"
        + "}\n\n"
        + "// The device's own language, restricted to what this app actually ships - overridden once\n"
        + "// a signed-in user's own saved preference loads (see useAuthenticated.ts).\n"
        + "function deviceLanguage(): Language {\n"
        + "  for (const locale of Localization.getLocales()) {\n"
        + "    if (locale.languageCode && isSupported(locale.languageCode)) return locale.languageCode\n"
        + "  }\n"
        + "  return 'en'\n"
        + "}\n\n"
        + "i18next.use(initReactI18next).init({\n"
        + "  lng: deviceLanguage(),\n"
        + "  fallbackLng: 'en',\n"
        + "  // A string left blank is not translated yet: English shows, or the key without English.\n"
        + "  returnEmptyString: false,\n"
        + "  resources: {\n"
        + resources_entries
        + "\n  },\n"
        + "  interpolation: { escapeValue: false },\n"
        + "})\n\n"
        + "export function setLanguage(language: string): void {\n"
        + "  if (isSupported(language) && language !== i18next.language) void i18next.changeLanguage(language)\n"
        + "}\n\n"
        + "/** Narrows the languages shown to those the server offers; one no longer offered gives way to the"
        + " device's. */\n"
        + "export function offerLanguages(codes: readonly string[]): void {\n"
        + "  const shipped = SUPPORTED_LANGUAGES.filter((code) => codes.includes(code))\n"
        + "  offered = shipped.length ? shipped : SUPPORTED_LANGUAGES\n"
        + "  if (!isSupported(i18next.language)) void i18next.changeLanguage(deviceLanguage())\n"
        + "}\n\n"
        + "export function offeredLanguages(): readonly Language[] {\n"
        + "  return offered\n"
        + "}\n\n"
        + "export { useTranslation }\n"
        + "export default i18next\n"
    )
    (MOBILE_LIB / "i18n.ts").write_text(content)


def launch_checklist() -> str:
    """SETUP.md's own checklist, so the two can't drift, with each legal document named and where it goes."""
    steps = [line for line in Path("SETUP.md").read_text().splitlines() if line.startswith("- [ ] [")]
    lines = ["Before launch - SETUP.md walks through each:"]
    for step in steps:
        title = step[len("- [ ] [") : step.index("](")]
        lines.append(f"  [ ] {title}{step[step.index(')') + 1 :]}")
        if title == "Legal documents":
            if LEGAL_DOCUMENTS == "excluded":
                lines[-1] += " - excluded: there is no documents app"
            elif not LEGAL_SLUGS:
                lines[-1] += " - none: signup asks no one to agree to anything"
            for slug in LEGAL_SLUGS:
                lines.append(
                    f"      [ ] {LEGAL_TITLES[slug]}: write and publish it at https://admin.{DOMAIN}/documents;"
                    f" it is read at https://{DOMAIN}/docs/legal/{slug}"
                )
    return "\n".join(lines)


def generate_lock_files() -> list[str]:
    """Locks only after rendering: a lock file names the project's own slug, so a templated one would mismatch.

    Skipped under ISIK_TEMPLATE_SKIP_LOCKFILES for structural tests. Returns warnings rather than raising, so a
    missing uv/npm doesn't fail generation.
    """
    if os.environ.get("ISIK_TEMPLATE_SKIP_LOCKFILES"):
        return []

    warnings = []

    if shutil.which("uv") is None:
        warnings.append(
            f"uv not found on PATH - run `uv lock` inside {PROJECT_SLUG}/ yourself, then commit "
            "uv.lock before the backend Dockerfile's `uv sync --frozen` will work."
        )
    elif subprocess.run(["uv", "lock"], cwd=PROJECT_SLUG).returncode != 0:
        warnings.append(f"`uv lock` failed - fix the issue above, then rerun it inside {PROJECT_SLUG}/.")

    if shutil.which("npm") is None:
        warnings.append(
            f"npm not found on PATH - run `npm install` inside {PROJECT_SLUG}-frontend/ yourself, then "
            "commit package-lock.json before `npm ci` will work."
        )
    elif subprocess.run(["npm", "install"], cwd=f"{PROJECT_SLUG}-frontend").returncode != 0:
        warnings.append(f"`npm install` failed - fix the issue above, then rerun it inside {PROJECT_SLUG}-frontend/.")

    return warnings


def drop_unused_translation_keys(translation_files: list[Path]) -> str | None:
    """The catalogs hold every feature's strings; the ones this project left out go, as its own check would demand.

    Needs the frontend installed, so it follows the lock files. Returns a warning rather than raising, like them.
    """
    cli = Path(f"{PROJECT_SLUG}-frontend/node_modules/.bin/i18next-cli")
    apps = [WEB_SRC.parent] + ([MOBILE_LIB.parent] if INCLUDE_MOBILE else [])
    by_hand = (
        f"run `npx i18next-cli extract` in {' and '.join(str(app) for app in apps)} once the frontend is installed, "
        "and drop the same keys from the other languages, or `npm run lint` names them."
    )
    if not cli.exists():
        return f"The translation catalogs still hold the strings of what this bake left out - {by_hand}"
    for app in apps:
        extracted = subprocess.run([str(cli.resolve()), "extract", "--quiet"], cwd=app, stdout=subprocess.DEVNULL)
        if extracted.returncode != 0:
            return f"Dropping unused translation strings failed in {app} - fix the issue above, then {by_hand}"
    # The other languages were copied from English before it shrank.
    for path in translation_files:
        if path.suffix != ".json":
            continue
        english = path.parent.parent / "en" / path.name if path.parent.name != "locales" else path.parent / "en.json"
        kept = json.loads(english.read_text())
        catalog = json.loads(path.read_text())
        path.write_text(json.dumps({key: value for key, value in catalog.items() if key in kept}, indent=2) + "\n")
    return None


def write_development_signing_key() -> str | None:
    """A provider generated on needs a key to sign id_tokens before it starts at all: .env.example gets one for
    development, as it has its other local-insecure secrets, and setup.sh makes a fresh one for a real deployment.
    Returns a warning when openssl isn't there to make it."""
    if OAUTH_PROVIDER in ("off", "excluded"):
        return None
    if shutil.which("openssl") is None:
        return "openssl not found - set OAUTH_PROVIDER__SIGNING_KEY in .env before starting the backend."
    made = subprocess.run(
        ["openssl", "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048"],
        capture_output=True,
        text=True,
        check=True,
    )
    # One line, its breaks spelled \n, which the backend reads back.
    key = made.stdout.strip().replace("\n", "\\n")
    name = f"{CONFIG_PREFIX}__OAUTH_PROVIDER__SIGNING_KEY"
    example = Path(".env.example")
    written = f'# Development only: setup.sh makes a new one for a real deployment.\n{name}="{key}"\n'
    example.write_text(example.read_text().replace(f"#{name}=\n", written, 1))
    return None


def remove_legal_documents() -> None:
    """The documents app whole, and everything that shows, writes or agrees to a document. The attachments, the
    storage disclosure and its page stay."""
    shutil.rmtree(f"{PROJECT_SLUG}/apps/documents")
    shutil.rmtree(f"{PROJECT_SLUG}/properties/documents")
    shutil.rmtree(f"{PROJECT_SLUG}/templates/notifications/new_legal_version")
    web = f"{PROJECT_SLUG}-frontend/apps/web/src"
    for screen in ("app/docs/legal", "app/admin/documents"):
        shutil.rmtree(f"{web}/{screen}")
        shutil.rmtree(f"{web}/__tests__/{screen}")
    for module in (
        "components/app-legal/LegalConsentNotice",
        "components/app-legal/LegalBar",
        "components/app-admin/LegalVersionEditor",
        "components/app-admin/NewDraftButton",
    ):
        os.remove(f"{web}/{module}.tsx")
        os.remove(f"{web}/__tests__/{module}.test.tsx")
    os.remove(f"{web}/components/app-legal/legalDocumentPage.tsx")
    # The documents' pages alone render Markdown.
    for module in ("components/app/Markdown.tsx", "lib/markdownHeadings.ts"):
        os.remove(f"{web}/{module}")
    os.remove(f"{web}/__tests__/components/app/Markdown.test.tsx")
    os.remove(f"{web}/__tests__/lib/markdownHeadings.test.ts")
    os.remove(f"{PROJECT_SLUG}-frontend/apps/web/properties/browser/lib/markdownHeadings.property.ts")
    os.remove(f"{PROJECT_SLUG}-frontend/apps/web/properties/browser/lib/legalDocumentList.property.ts")
    os.remove(f"{web}/lib/legalDocuments.ts")
    os.remove(f"{web}/lib/legalDocumentList.ts")
    os.remove(f"{web}/__tests__/lib/legalDocuments.test.ts")
    os.remove(f"{web}/__tests__/lib/legalDocumentList.test.ts")
    os.remove(f"{web}/__tests__/support/legalDocuments.json")
    os.remove(f"{web}/__tests__/support/legalDocumentList.ts")
    # What asks people to agree to a new version.
    for module in (
        "src/components/app-legal/AgreementGate.tsx",
        "src/components/app-legal/AgreementQuestion.tsx",
        "src/__tests__/components/app-legal/AgreementGate.test.tsx",
        "src/lib/agreements.ts",
        "src/__tests__/lib/agreements.test.ts",
        "src/lib/useAgreements.ts",
        "src/lib/useLegalVersion.ts",
        "properties/browser/components/agreements.property.tsx",
    ):
        os.remove(f"{PROJECT_SLUG}-frontend/apps/web/{module}")
    os.remove("e2e/playwright/tests/legal/agreement.spec.ts")
    os.remove("e2e/playwright/tests/legal/legal-pages.spec.ts")
    os.remove("e2e/playwright/tests/legal/references.spec.ts")
    os.remove("e2e/playwright/tests/admin/legal-editor.spec.ts")
    if INCLUDE_MOBILE:
        mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
        for module in (
            "lib/legalDocuments.ts",
            "components/LegalConsentNotice.tsx",
            "jest/legalDocuments.js",
            "__tests__/lib/legalDocuments.test.ts",
            "properties/lib/legalDocuments.property.ts",
            "__tests__/components/LegalConsentNotice.test.tsx",
            "__tests__/components/LegalConsentNotice.none.test.tsx",
            "__tests__/components/LegalConsentNotice.longer-list.test.tsx",
            "properties/components/legalList.property.tsx",
            "components/AgreementGate.tsx",
            "components/AgreementQuestion.tsx",
            "__tests__/components/AgreementGate.test.tsx",
            "lib/useAgreements.ts",
            "properties/components/agreements.property.tsx",
        ):
            os.remove(f"{mobile}/{module}")
        # Its only test left is the documents' switch where phone and social login are excluded too.
        if PHONE == "excluded" and SOCIAL_LOGIN == "excluded":
            os.remove(f"{mobile}/properties/lib/switches.property.ts")


def remove_attachments() -> None:
    """The attachments app whole, the admin's Attachments and Libraries, and the rich text that shows images: its
    editor and schema. Only ever with legal documents excluded too, their one user."""
    for directory in ("apps/attachments", "apps/references", "properties/attachments", "richtext"):
        shutil.rmtree(f"{PROJECT_SLUG}/{directory}")
    os.remove("scripts/pre-commit/richtext_schema.sh")
    web = f"{PROJECT_SLUG}-frontend/apps/web"
    for screen in ("app/admin/attachments", "app/admin/libraries"):
        shutil.rmtree(f"{web}/src/{screen}")
        shutil.rmtree(f"{web}/src/__tests__/{screen}")
    for module in (
        "components/app-admin/AttachmentDetailsForm.tsx",
        "components/app-admin/AttachmentLibraries.tsx",
        "components/app-admin/AttachmentLink.tsx",
        "components/app-admin/AttachmentsBulkActions.tsx",
        "__tests__/components/app-admin/AttachmentsBulkActions.test.tsx",
        "components/app-admin/DeleteAttachmentButton.tsx",
        "components/app-admin/UploadAttachmentButton.tsx",
        "__tests__/components/app-admin/attachmentManagement.test.tsx",
        "lib/attachments.ts",
        "__tests__/lib/attachments.test.ts",
        "lib/attachmentUrls.ts",
        "__tests__/lib/attachmentUrls.test.ts",
        "components/app/LibraryPicker.tsx",
        "__tests__/components/app/LibraryPicker.test.tsx",
        "components/app/RichTextEditor.tsx",
        "__tests__/components/app/RichTextEditor.test.tsx",
        "components/app/ReferenceChip.tsx",
        "__tests__/components/app/ReferenceChip.test.tsx",
        "components/app/VariableChip.tsx",
        "__tests__/components/app/VariableChip.test.tsx",
        "lib/richTextExtensions.ts",
        "__tests__/lib/richTextExtensions.test.ts",
    ):
        os.remove(f"{web}/src/{module}")
    for module in (
        "properties/browser/components/attachments.property.tsx",
        "properties/browser/components/references.property.tsx",
        "properties/browser/components/variables.property.tsx",
        # What the legal documents leave of it is the rich-text editor's.
        "properties/browser/components/legal.property.tsx",
        "properties/server/lib/attachmentUrls.property.ts",
        "scripts/tiptap-schema.ts",
    ):
        os.remove(f"{web}/{module}")
    for test in ("references", "upload"):
        os.remove(f"{PROJECT_SLUG}-frontend/packages/api/src/__tests__/{test}.test.ts")
    # JSON has no comments to hang a Jinja block on. The tiptap packages stay: the plain Editor is built on them too.
    manifest = Path(web) / "package.json"
    package = json.loads(manifest.read_text())
    del package["scripts"]["richtext:schema"]
    manifest.write_text(json.dumps(package, indent=2) + "\n")


# What only the export of people uses.
PEOPLE_EXPORT_FILES = (
    f"{PROJECT_SLUG}/apps/users/people_export.py",
    f"{PROJECT_SLUG}/apps/users/api/permissions/people_export_on.py",
    f"{PROJECT_SLUG}/apps/users/tests/test_people_export.py",
    f"{PROJECT_SLUG}/properties/users/test_people_export.py",
    f"{PROJECT_SLUG}-frontend/apps/web/src/lib/peopleExport.ts",
    f"{PROJECT_SLUG}-frontend/apps/web/src/components/app-admin/ColumnPicker.tsx",
    f"{PROJECT_SLUG}-frontend/apps/web/src/components/app-admin/LastExport.tsx",
    f"{PROJECT_SLUG}-frontend/apps/web/src/components/app-admin/PeopleExport.tsx",
    f"{PROJECT_SLUG}-frontend/apps/web/src/__tests__/lib/peopleExport.test.ts",
    f"{PROJECT_SLUG}-frontend/apps/web/src/__tests__/components/app-admin/ColumnPicker.test.tsx",
    f"{PROJECT_SLUG}-frontend/apps/web/src/__tests__/components/app-admin/LastExport.test.tsx",
    f"{PROJECT_SLUG}-frontend/apps/web/src/__tests__/components/app-admin/PeopleExport.test.tsx",
    f"{PROJECT_SLUG}-frontend/apps/web/properties/browser/components/peopleExport.property.tsx",
    "e2e/playwright/tests/admin/people-export.spec.ts",
)


def remove_docs() -> None:
    """The pages about what this bake left out; docs/INDEX.md leaves out their lines itself."""
    left_out = {
        "app-sessions": not INCLUDE_MOBILE,
        "attachments": ATTACHMENTS == "excluded",
        "billing": BILLING == "excluded",
        "data-export": DATA_EXPORT == "excluded",
        "impersonation": IMPERSONATION == "excluded",
        "invitations": INVITATIONS == "excluded",
        "legal-documents": LEGAL_DOCUMENTS == "excluded",
        "mobile": not INCLUDE_MOBILE,
        "oauth-provider": OAUTH_PROVIDER == "excluded",
        "people-export": PEOPLE_EXPORT == "excluded",
        "personal-access-tokens": PERSONAL_ACCESS_TOKENS == "excluded",
        "offline": OFFLINE == "excluded",
        "phone": PHONE == "excluded",
        "profile-photos": PROFILE_PHOTO == "excluded",
        "references": ATTACHMENTS == "excluded",
        "social-login": SOCIAL_LOGIN == "excluded",
        "store-events": BILLING == "excluded",
        "webhooks": WEBHOOKS == "excluded",
    }
    for page, is_left_out in left_out.items():
        if is_left_out:
            os.remove(f"docs/{page}.md")


def main() -> None:
    remove_docs()
    if ATTACHMENTS == "excluded":
        remove_attachments()
    if LEGAL_DOCUMENTS == "excluded":
        remove_legal_documents()
    # The one source every icon is drawn from; without one, the placeholder stays.
    if ICON:
        shutil.copyfile(os.path.expanduser(ICON), f"{PROJECT_SLUG}-frontend/packages/brand/icon.png")
    # Not a Jinja-conditional directory name: rendered empty, cookiecutter targets the existing "apps" and fails.
    if not INCLUDE_MOBILE:
        shutil.rmtree(f"{PROJECT_SLUG}-frontend/apps/mobile")
    notification_api = f"{PROJECT_SLUG}/apps/notifications/api"
    if WEBHOOKS == "excluded":
        for module in (
            "viewsets/endpoint.py",
            "viewsets/delivery.py",
            "viewsets/staff_webhook_endpoint.py",
            "viewsets/staff_webhook_delivery.py",
            "serializers/staff_webhook_endpoint.py",
            "serializers/staff_webhook_delivery.py",
            "webhooks_switch.py",
        ):
            os.remove(f"{notification_api}/{module}")
        os.remove(f"{PROJECT_SLUG}/apps/notifications/tests/test_webhooks.py")
        os.remove(f"{PROJECT_SLUG}/apps/notifications/tests/test_staff_webhooks.py")
        os.remove(f"{PROJECT_SLUG}/properties/notifications/test_staff_webhooks.py")
        os.remove(f"{PROJECT_SLUG}/scripts/webhooks_on.py")
        web = f"{PROJECT_SLUG}-frontend/apps/web/src"
        for screen in ("app/webhooks", "app/admin/webhooks", "components/app-webhooks"):
            shutil.rmtree(f"{web}/{screen}")
            shutil.rmtree(f"{web}/__tests__/{screen}")
        os.remove(f"{web}/lib/useWebhookEndpoints.ts")
        os.remove(f"{PROJECT_SLUG}-frontend/apps/web/properties/browser/components/webhooks.property.tsx")
    if PHONE == "excluded":
        os.remove(f"{PROJECT_SLUG}/apps/users/reauthentication/views/manage_phone.py")
        os.remove(f"{PROJECT_SLUG}/apps/users/reauthentication/views/resend_phone_code.py")
        os.remove(f"{PROJECT_SLUG}/apps/users/phone_switch.py")
        os.remove(f"{PROJECT_SLUG}/apps/users/phone_check.py")
        os.remove(f"{PROJECT_SLUG}/apps/users/tests/test_phone_check.py")
        os.remove(f"{PROJECT_SLUG}/apps/users/tests/test_phone.py")
        os.remove(f"{PROJECT_SLUG}/apps/users/tests/test_phone_switch.py")
        os.remove(f"{PROJECT_SLUG}/properties/users/test_phone_adapter.py")
        os.remove(f"{PROJECT_SLUG}/properties/users/test_new_phone_number.py")
        web = f"{PROJECT_SLUG}-frontend/apps/web/src"
        for screen in ("app/auth/verify-phone", "app/profile/(tabs)/phone"):
            shutil.rmtree(f"{web}/{screen}")
        for module in (
            "components/app-auth/VerifyPhoneForm.tsx",
            "components/app-auth/PhoneSection.tsx",
            "lib/usePhoneNumber.ts",
            "lib/useVerifyPhone.ts",
            "__tests__/components/app-auth/VerifyPhoneForm.test.tsx",
            "__tests__/components/app-auth/PhoneSection.test.tsx",
            "__tests__/app/auth/verify-phone.test.tsx",
            "__tests__/app/profile/(tabs)/phone.test.tsx",
        ):
            os.remove(f"{web}/{module}")
        os.remove(f"{PROJECT_SLUG}-frontend/apps/web/properties/browser/components/phone.property.tsx")
        for module in ("e2e/playwright/tests/sms.ts", "e2e/playwright/tests/profile/phone.spec.ts"):
            os.remove(module)
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for module in (
                "app/verify-phone.tsx",
                "app/(authenticated)/profile/phone.tsx",
                "lib/usePhoneNumber.ts",
                "lib/useVerifyPhone.ts",
                "lib/useTextsToLog.ts",
                "__tests__/lib/useTextsToLog.test.ts",
                "__tests__/app/verify-phone.test.tsx",
                "__tests__/app/(authenticated)/profile/phone.test.tsx",
                "properties/app/auth/verify-phone.property.tsx",
                "properties/app/signedIn/phone.property.tsx",
            ):
                os.remove(f"{mobile}/{module}")
    if OAUTH_PROVIDER == "excluded":
        shutil.rmtree(f"{PROJECT_SLUG}/apps/oauth_provider")
        shutil.rmtree(f"{PROJECT_SLUG}/properties/oauth_provider")
        # The reviewers are the applications' audience alone.
        os.remove(f"{PROJECT_SLUG}/apps/notifications/audiences.py")
        if PERSONAL_ACCESS_TOKENS == "excluded":
            # A scope is what a token or an application is given; with neither, nothing names one.
            shutil.rmtree(f"{PROJECT_SLUG}/apps/users/api/fields")
            os.remove(f"{PROJECT_SLUG}/apps/users/tests/test_scope_field.py")
            os.remove(f"{PROJECT_SLUG}/apps/users/api/serializers/delegatable_scope.py")
            # MFA__PAUSE_TOKENS has no token to pause.
            os.remove(f"{PROJECT_SLUG}/apps/users/token_pause.py")
            os.remove(f"{PROJECT_SLUG}/apps/users/tests/test_token_pause.py")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for module in (
                "app/(authenticated)/profile/applications.tsx",
                "__tests__/app/(authenticated)/profile/applications.test.tsx",
                "properties/app/signedIn/applications.property.tsx",
                "app/(authenticated)/profile/device.tsx",
                "__tests__/app/(authenticated)/profile/device.test.tsx",
                "properties/app/signedIn/device.property.tsx",
                "properties/app/signedIn/registeredApplications.property.tsx",
                "components/ApplicationFields.tsx",
                "components/IssuedSecret.tsx",
                "components/ScopeChoices.tsx",
                "lib/applications.ts",
                "__tests__/lib/applications.test.ts",
                "lib/useAuthorizedApplications.ts",
                "lib/useDeviceAnswer.ts",
                "lib/useRegisterApplication.ts",
                "lib/useRegisteredApplication.ts",
                "lib/useRegisteredApplications.ts",
            ):
                os.remove(f"{mobile}/{module}")
            shutil.rmtree(f"{mobile}/app/(authenticated)/profile/registered")
            shutil.rmtree(f"{mobile}/__tests__/app/(authenticated)/profile/registered")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for screen in (
            "app/applications",
            "app/admin/app-approvals",
            "app/device",
            "app/auth/oauth",
            "app/profile/(tabs)/applications",
            "components/app-device",
        ):
            shutil.rmtree(f"{web}/src/{screen}")
            shutil.rmtree(f"{web}/src/__tests__/{screen}")
        # The scope checklist stays: tokens, groups and people use it.
        modules = [
            *(
                f"components/app-applications/{name}"
                for name in (
                    "ApplicationLifecycle",
                    "ApplicationStatusBadge",
                    "ApprovalPanel",
                    "EditApplicationForm",
                    "IssuedSecret",
                    "RegisterApplication",
                    "RegisterApplicationForm",
                    "RotateSecretPanel",
                )
            ),
            "components/app-auth/AuthorizedApplicationsList",
            "components/app-auth/ConsentSignOut",
        ]
        for module in modules:
            os.remove(f"{web}/src/{module}.tsx")
            os.remove(f"{web}/src/__tests__/{module}.test.tsx")
        for module in ("applicationGrant", "applicationApproval", "redirectUris"):
            os.remove(f"{web}/src/lib/{module}.ts")
            os.remove(f"{web}/src/__tests__/lib/{module}.test.ts")
        for module in ("useEditApplication", "useRegisterApplication"):
            os.remove(f"{web}/src/lib/{module}.ts")
        os.remove(f"{web}/properties/browser/components/applications.property.tsx")
        for spec in ("oauth-provider", "device-authorization"):
            os.remove(f"e2e/playwright/tests/auth/{spec}.spec.ts")
    # The per-person endpoint limit is a feature's effect only where each person registers their own: the only
    # feature there is to grant, so to sweep.
    if WEBHOOKS != "users":
        os.remove(f"{PROJECT_SLUG}/properties/notifications/test_endpoint_limit.py")
        os.remove(f"{PROJECT_SLUG}/apps/features/tests/test_sweep.py")
        # The limit is an effect of the feature: its table, and the migration that makes it, go with it.
        os.remove(f"{PROJECT_SLUG}/apps/notifications/models/webhook_limits.py")
        os.remove(f"{PROJECT_SLUG}/apps/notifications/migrations/0003_webhook_limits.py")
        os.remove("e2e/playwright/tests/admin/feature-changes.spec.ts")
    # What hides a switched-off feature's grant or setting: webhooks' per person, and personal access tokens' lifetime.
    if WEBHOOKS != "users" and PERSONAL_ACCESS_TOKENS == "excluded":
        os.remove(f"{PROJECT_SLUG}/apps/features/visible.py")
        os.remove(f"{PROJECT_SLUG}/apps/features/tests/test_visible.py")
    if PERSONAL_ACCESS_TOKENS == "excluded":
        users = f"{PROJECT_SLUG}/apps/users"
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        # The tokens' own app holds their models and migrations: gone whole.
        shutil.rmtree(f"{PROJECT_SLUG}/apps/tokens")
        for module in (
            "api/serializers/personal_access_token",
            "api/viewsets/personal_access_token",
            "api/serializers/staff_personal_access_token",
            "api/serializers/picked_tokens",
            "api/viewsets/staff_personal_access_token",
            "api/permissions/may_revoke_tokens",
            "tests/test_staff_personal_access_tokens_api",
            "authentication",
            "personal_access_tokens",
            "schema",
            "tests/test_personal_access_token_authentication",
            "tests/test_personal_access_tokens_api",
            "tests/test_token_lifetime",
        ):
            os.remove(f"{users}/{module}.py")
        shutil.rmtree(f"{web}/src/app/profile/(tabs)/tokens")
        shutil.rmtree(f"{web}/src/__tests__/app/profile/(tabs)/tokens")
        # Staff's view of everybody's tokens goes with them.
        shutil.rmtree(f"{web}/src/app/admin/tokens")
        shutil.rmtree(f"{web}/src/__tests__/app/admin/tokens")
        os.remove(f"{web}/src/components/app-admin/RevokeTokenButton.tsx")
        os.remove(f"{web}/src/__tests__/components/app-admin/RevokeTokenButton.test.tsx")
        os.remove(f"{web}/src/components/app-admin/TokensBulkActions.tsx")
        for module in ("PersonalAccessTokenForm", "PersonalAccessTokensList"):
            os.remove(f"{web}/src/components/app-auth/{module}.tsx")
            os.remove(f"{web}/src/__tests__/components/app-auth/{module}.test.tsx")
        for module in ("useMakeToken", "usePersonalAccessTokens"):
            os.remove(f"{web}/src/lib/{module}.ts")
        os.remove(f"{web}/properties/browser/components/tokens.property.tsx")
        # The inbox and settings specs go through a token and its longest lifetime.
        for spec in ("notifications", "personal-access-tokens", "settings"):
            os.remove(f"e2e/playwright/tests/profile/{spec}.spec.ts")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for module in (
                "app/(authenticated)/profile/tokens.tsx",
                "lib/personalAccessTokens.ts",
                "lib/usePersonalAccessTokens.ts",
                "__tests__/app/(authenticated)/profile/tokens.test.tsx",
                "__tests__/lib/personalAccessTokens.test.ts",
                "properties/app/signedIn/tokens.property.tsx",
            ):
                os.remove(f"{mobile}/{module}")
    if OAUTH_PROVIDER == "excluded" and PERSONAL_ACCESS_TOKENS == "excluded":
        for module in ("issued_tokens", "tests/test_issued_tokens"):
            os.remove(f"{PROJECT_SLUG}/apps/common/{module}.py")
        os.remove(f"{PROJECT_SLUG}/properties/common/test_issued_tokens.py")
    if OAUTH_PROVIDER == "excluded" and PERSONAL_ACCESS_TOKENS == "excluded" and INCLUDE_MOBILE:
        # Scopes and what is shown once are on the token and application screens alone.
        for module in (
            "lib/scopes.ts",
            "__tests__/lib/scopes.test.ts",
            "components/OneTimeSecret.tsx",
            "__tests__/components/OneTimeSecret.test.tsx",
            "properties/components/oneTimeSecret.property.tsx",
        ):
            os.remove(f"{PROJECT_SLUG}-frontend/apps/mobile/{module}")
    if SOCIAL_LOGIN == "excluded":
        users = f"{PROJECT_SLUG}/apps/users"
        for module in (
            "social_login",
            "adapters/social_account",
            "backends/superusers_only_without_passwords",
            "models/recorded_connection",
            "reauthentication/forms/prove_with_provider",
            "reauthentication/forms/provider_token",
            "reauthentication/views/manage_providers",
            "reauthentication/views/prove_with_provider",
            "reauthentication/views/ask_to_prove_with_provider_token",
            "reauthentication/views/prove_with_provider_token",
            "reauthentication/views/provider_token",
            "reauthentication/views/redirect_to_provider",
            "tests/test_social_login",
            "tests/test_social_login_only",
            "tests/test_social_login_switch",
            "tests/test_reauthentication_provider",
            "tests/test_reauthentication_provider_token",
            "tests/test_apple_in_browser",
        ):
            os.remove(f"{users}/{module}.py")
        shutil.rmtree(f"{users}/apple_in_browser")
        # test_reauthentication_proof covers with_query, which only the provider redirect uses.
        for module in (
            "test_proving_with_a_provider",
            "test_proving_with_apple",
            "test_apple_in_browser",
            "test_social_login_only",
            "test_reauthentication_proof",
        ):
            os.remove(f"{PROJECT_SLUG}/properties/users/{module}.py")
        shutil.rmtree(f"{PROJECT_SLUG}/templates/socialaccount")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for screen in (
            "app/auth/callback-complete",
            "app/auth/complete-signup",
            "app/auth/provider-error",
            "app/profile/(tabs)/connections",
        ):
            shutil.rmtree(f"{web}/src/{screen}")
            os.remove(f"{web}/src/__tests__/{screen}.test.tsx")
        for name in (
            "SocialLoginButtons",
            "SocialLoginSection",
            "SeparatorWithText",
            "ConnectionsList",
            "ProviderIcon",
            "CompleteSignupForm",
        ):
            os.remove(f"{web}/src/components/app-auth/{name}.tsx")
            os.remove(f"{web}/src/__tests__/components/app-auth/{name}.test.tsx")
        os.remove(f"{web}/src/components/app-auth/icons/brands.tsx")
        # The divider above the providers was the only use of the base separator.
        os.remove(f"{web}/src/components/base/separator.tsx")
        os.remove(f"{web}/src/__tests__/components/base/separator.test.tsx")
        for module in ("socialProviders", "passwords"):
            os.remove(f"{web}/src/lib/{module}.ts")
            os.remove(f"{web}/src/__tests__/lib/{module}.test.ts")
        for module in ("useCompleteSignup", "useConnections"):
            os.remove(f"{web}/src/lib/{module}.ts")
        os.remove(f"{web}/properties/browser/components/socialLogin.property.tsx")
        mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
        if os.path.isdir(mobile):
            for module in (
                "lib/socialProviders.ts",
                "lib/nativeSignIn.ts",
                "lib/useCompleteSignup.ts",
                "lib/useConnections.ts",
                "app/+native-intent.ts",
                "components/SocialLoginButtons.tsx",
                "components/ProveWithApple.tsx",
                "app/complete-signup.tsx",
                "app/(authenticated)/profile/connections.tsx",
                "__tests__/lib/socialProviders.test.ts",
                "__tests__/lib/nativeSignIn.test.ts",
                "__tests__/components/SocialLoginButtons.test.tsx",
                "__tests__/components/ProveWithApple.test.tsx",
                "__tests__/app/native-intent.test.ts",
                "__tests__/app/complete-signup.test.tsx",
                "__tests__/app/(authenticated)/profile/connections.test.tsx",
                "properties/app/auth/complete-signup.property.tsx",
                "properties/app/auth/social-login.property.tsx",
                "properties/lib/appleInBrowser.property.ts",
                "properties/app/signedIn/connections.property.tsx",
                "properties/app/signedIn/proveWithApple.property.tsx",
            ):
                os.remove(f"{mobile}/{module}")
        for spec in ("auth/social-login", "profile/connections", "profile/reauthentication-social"):
            os.remove(f"e2e/playwright/tests/{spec}.spec.ts")
        # The test identity provider those specs signed in at.
        os.remove("e2e/docker-compose.authentik-for-e2e.yml")
        shutil.rmtree("e2e/authentik-blueprints")
    if IMPERSONATION == "excluded":
        for module in (
            "apps/users/impersonation",
            "apps/users/history_actor",
            "apps/users/api/permissions/impersonation_on",
            "apps/users/api/permissions/may_impersonate",
            # Only the support sessions are staff's alone to read.
            "apps/users/api/permissions/staff_only",
            "apps/users/api/serializers/support_session",
            "apps/users/api/serializers/impersonator",
            "apps/users/api/serializers/impersonation_start",
            "apps/users/api/serializers/impersonation_stopped",
            "apps/users/api/viewsets/impersonation",
            "apps/users/api/serializers/staff_support_session",
            "apps/users/api/viewsets/staff_support_session",
            "apps/users/tests/test_support_sessions_api",
            "apps/users/tests/test_impersonation",
            "properties/users/test_impersonation",
            "apps/common/middleware/history",
        ):
            os.remove(f"{PROJECT_SLUG}/{module}.py")
        # The support sessions' own app holds their model and migrations: gone whole.
        shutil.rmtree(f"{PROJECT_SLUG}/apps/impersonation")
        shutil.rmtree(f"{PROJECT_SLUG}/templates/notifications/support_session_started")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for module in (
            "lib/impersonation.ts",
            "components/app-auth/ImpersonationBanner.tsx",
            "components/app-auth/SupportSessionsList.tsx",
            "components/app-admin/ImpersonateButton.tsx",
            "__tests__/lib/impersonation.test.ts",
            "__tests__/components/app-auth/ImpersonationBanner.test.tsx",
            "__tests__/components/app-auth/SupportSessionsList.test.tsx",
            "__tests__/components/app-admin/ImpersonateButton.test.tsx",
        ):
            os.remove(f"{web}/src/{module}")
        os.remove(f"{web}/properties/browser/app/impersonation.property.tsx")
        shutil.rmtree(f"{web}/src/app/admin/support-sessions")
        shutil.rmtree(f"{web}/src/__tests__/app/admin/support-sessions")
    if INVITATIONS == "excluded":
        # Its own app, mail and all.
        shutil.rmtree(f"{PROJECT_SLUG}/apps/invitations")
        shutil.rmtree(f"{PROJECT_SLUG}/templates/invitations")
        shutil.rmtree(f"{PROJECT_SLUG}/properties/invitations")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for tree in (
            "src/components/app-invitations",
            "src/app/admin/invitations",
            "src/app/admin/join-links",
            "src/app/auth/invitation",
            "src/__tests__/components/app-invitations",
            "src/__tests__/app/admin/invitations",
            "src/__tests__/app/admin/join-links",
            "src/__tests__/app/auth/invitation",
        ):
            shutil.rmtree(f"{web}/{tree}")
        if PERSONAL_ACCESS_TOKENS == "excluded":
            os.remove(f"{web}/src/lib/endOfDay.ts")
            os.remove(f"{web}/src/__tests__/lib/endOfDay.test.ts")
        for path in (
            "src/lib/invited.ts",
            "src/lib/useAddressCode.ts",
            "src/__tests__/lib/invited.test.ts",
            "properties/browser/components/invitations.property.tsx",
        ):
            os.remove(f"{web}/{path}")
        os.remove("e2e/playwright/tests/auth/invitations.spec.ts")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            shutil.rmtree(f"{mobile}/app/auth/invitation")
            shutil.rmtree(f"{mobile}/__tests__/app/auth/invitation")
            for path in (
                "lib/invitation.ts",
                "lib/useInvitation.ts",
                "lib/useInvitedAs.ts",
                "lib/useAddressCode.ts",
                "app/address-code.tsx",
                "__tests__/app/address-code.test.tsx",
                "__tests__/lib/useInvitedAs.test.ts",
                "components/InvitedAsNotice.tsx",
                "__tests__/lib/invitation.test.ts",
                "__tests__/components/InvitedAsNotice.test.tsx",
                "properties/app/auth/invitation.property.tsx",
            ):
                os.remove(f"{mobile}/{path}")
    if BILLING != "excluded":
        # isik's inbound webhooks are kept in billing's table there.
        os.remove(f"{PROJECT_SLUG}/apps/notifications/models/inbound_event.py")
        os.remove(f"{PROJECT_SLUG}/apps/notifications/migrations/0008_inbound_event.py")
    if BILLING == "excluded":
        shutil.rmtree(f"{PROJECT_SLUG}/apps/billing")
        shutil.rmtree(f"{PROJECT_SLUG}/properties/billing")
        for notices in ("billing", "notifications/subscription_changed", "notifications/trial_ending"):
            shutil.rmtree(f"{PROJECT_SLUG}/templates/{notices}")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        shutil.rmtree(f"{web}/src/app/admin/store-events")
        shutil.rmtree(f"{web}/src/__tests__/app/admin/store-events")
        for path in (
            "src/components/app-admin/RetryStoreEventButton.tsx",
            "src/lib/storeEvents.ts",
            "src/__tests__/components/app-admin/RetryStoreEventButton.test.tsx",
            "src/__tests__/lib/storeEvents.test.ts",
            "properties/browser/components/storeEvents.property.tsx",
        ):
            os.remove(f"{web}/{path}")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for path in (
                "app/(authenticated)/profile/membership.tsx",
                "lib/billing.ts",
                "lib/useMembership.ts",
                "lib/purchases.ts",
                "components/NeedsFeature.tsx",
                "components/Paywall.tsx",
                "__tests__/components/NeedsFeature.test.tsx",
                "properties/components/needsFeature.property.tsx",
                "__tests__/app/(authenticated)/profile/membership.test.tsx",
                "__tests__/lib/billing.test.ts",
                "__tests__/lib/purchases.test.ts",
                "properties/app/signedIn/membership.property.tsx",
                "properties/lib/purchases.property.ts",
            ):
                os.remove(f"{mobile}/{path}")
    if PROFILE_PHOTO == "excluded":
        for module in (
            "apps/users/profile_photo",
            "apps/users/models/profile_photo",
            "apps/users/api/permissions/profile_photos_on",
            "apps/users/api/serializers/profile_photo",
            "apps/users/api/viewsets/profile_photo",
            "apps/users/migrations/0007_profile_photo",
            "apps/users/tests/test_profile_photo",
            "properties/users/test_profile_photo",
        ):
            os.remove(f"{PROJECT_SLUG}/{module}.py")
        os.remove(f"{PROJECT_SLUG}-frontend/packages/api/src/__tests__/photo.test.ts")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for path in (
            "src/lib/photoUrl.ts",
            "src/lib/useProfilePhoto.ts",
            "src/components/app/PersonPhoto.tsx",
            "src/components/app-admin/RemovePersonPhotoButton.tsx",
            "src/components/app-auth/ProfilePhoto.tsx",
            "src/__tests__/support/resolvingImage.ts",
            "src/__tests__/lib/photoUrl.test.ts",
            "src/__tests__/components/app/PersonPhoto.test.tsx",
            "src/__tests__/components/app-admin/RemovePersonPhotoButton.test.tsx",
            "src/__tests__/components/app-auth/ProfilePhoto.test.tsx",
            "properties/browser/components/photos.property.tsx",
        ):
            os.remove(f"{web}/{path}")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for path in (
                "components/ProfilePhoto.tsx",
                "lib/useProfilePhoto.ts",
                "__tests__/components/ProfilePhoto.test.tsx",
                "properties/components/profilePhoto.property.tsx",
            ):
                os.remove(f"{mobile}/{path}")
    if PEOPLE_EXPORT == "excluded":
        shutil.rmtree(f"{PROJECT_SLUG}/templates/notifications/people_export")
        for path in PEOPLE_EXPORT_FILES:
            os.remove(path)
        for tree in ("src/app/admin/people/exports", "src/__tests__/app/admin/people/exports"):
            shutil.rmtree(f"{PROJECT_SLUG}-frontend/apps/web/{tree}")
    if DATA_EXPORT == "excluded":
        for tree in ("apps/exports", "properties/exports", "templates/notifications/data_export"):
            shutil.rmtree(f"{PROJECT_SLUG}/{tree}")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for path in (
            "src/lib/dataExport.ts",
            "src/components/app-admin/ExportDataButton.tsx",
            "src/components/app-auth/DataExport.tsx",
            "src/__tests__/lib/dataExport.test.ts",
            "src/__tests__/components/app-admin/ExportDataButton.test.tsx",
            "src/__tests__/components/app-auth/DataExport.test.tsx",
            "properties/browser/components/dataExport.property.tsx",
        ):
            os.remove(f"{web}/{path}")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for path in (
                "app/(authenticated)/profile/data-export.tsx",
                "lib/saveDataExport.ts",
                "lib/useDataExport.ts",
                "__tests__/app/(authenticated)/profile/data-export.test.tsx",
                "__tests__/lib/saveDataExport.test.ts",
                "properties/app/signedIn/dataExport.property.tsx",
            ):
                os.remove(f"{mobile}/{path}")
    elif IMPERSONATION == "excluded":
        os.remove(f"{PROJECT_SLUG}/apps/exports/api/permissions/themselves_alone.py")
    if OFFLINE == "excluded":
        for tree in ("apps/offline", "properties/offline"):
            shutil.rmtree(f"{PROJECT_SLUG}/{tree}")
        for module in (
            "apps/notifications/api/serializers/inbox_read",
            "apps/users/api/serializers/profile",
            "apps/users/api/viewsets/profile",
            "apps/users/migrations/0011_offline",
            "apps/notifications/migrations/0006_offline",
        ):
            os.remove(f"{PROJECT_SLUG}/{module}.py")
        for path in ("check-sync.mjs", "src/offline.ts", "src/sync.json", "src/__tests__/offline.test.ts"):
            os.remove(f"{PROJECT_SLUG}-frontend/packages/api/{path}")
        os.remove("e2e/playwright/tests/profile/offline.spec.ts")
        web = f"{PROJECT_SLUG}-frontend/apps/web"
        for tree in (
            "src/app/offline",
            "src/components/app-offline",
            "src/__tests__/app/offline",
            "src/__tests__/components/app-offline",
        ):
            shutil.rmtree(f"{web}/{tree}")
        for path in (
            "src/lib/offline.ts",
            "src/lib/offlineChanges.ts",
            "src/lib/offlineKept.ts",
            "src/lib/useStaffEdit.ts",
            "src/components/app/OfflineProvider.tsx",
            "src/components/app/WaitingChanges.tsx",
            "src/components/app-auth/OfflinePanel.tsx",
            "src/__tests__/components/app/OfflineProvider.test.tsx",
            "src/__tests__/components/app/WaitingChanges.test.tsx",
            "src/__tests__/components/app-auth/OfflinePanel.test.tsx",
            "src/__tests__/lib/offline.test.ts",
            "src/__tests__/lib/offlineChanges.test.ts",
            "src/__tests__/lib/offlineKept.test.ts",
            "src/__tests__/lib/useStaffEdit.test.tsx",
            "src/__tests__/public/pushWorker.test.ts",
            "src/__tests__/support/offline.ts",
            "properties/browser/app/offline.property.tsx",
            "properties/support/device.ts",
        ):
            os.remove(f"{web}/{path}")
        if INCLUDE_MOBILE:
            mobile = f"{PROJECT_SLUG}-frontend/apps/mobile"
            for path in (
                "app/(authenticated)/profile/offline.tsx",
                "components/WaitingNote.tsx",
                "lib/offline.ts",
                "lib/useKeepCopy.ts",
                "lib/useOnDevice.ts",
                "jest/keychain.ts",
                "jest/offlineServer.ts",
                "__tests__/app/(authenticated)/offline.test.tsx",
                "__tests__/components/WaitingNote.test.tsx",
                "__tests__/app/(authenticated)/profile/offline.test.tsx",
                "__tests__/lib/offline.test.ts",
                "__tests__/lib/useKeepCopy.test.ts",
                "__tests__/lib/useOnDevice.test.ts",
                "properties/app/signedIn/offline.property.tsx",
                "properties/lib/offline.property.ts",
                "properties/support/signedIn/sync.ts",
            ):
                os.remove(f"{mobile}/{path}")
    if WEBHOOKS != "staff":
        os.remove(f"{notification_api}/deployment.py")
        os.remove(f"{notification_api}/permissions/may_manage_endpoints.py")
    # Staff read everybody's endpoints, and only a superuser changes somebody else's.
    if WEBHOOKS != "users":
        os.remove(f"{notification_api}/permissions/staff_read_superusers_change.py")

    translation_files, web_namespaces = scaffold_translation_files()
    if EXTRA_LANGUAGES:
        regenerate_web_i18n_config(web_namespaces)
        if INCLUDE_MOBILE:
            regenerate_mobile_i18n()

    lock_warnings = generate_lock_files()
    translation_warning = drop_unused_translation_keys(translation_files)
    if translation_warning:
        lock_warnings.append(translation_warning)
    key_warning = write_development_signing_key()
    if key_warning:
        lock_warnings.append(key_warning)
    # After the signing key, which edits the .env.example it reads.
    if subprocess.run([sys.executable, "scripts/settings_doc.py", "write"]).returncode != 0:
        lock_warnings.append(
            "docs/settings.md wasn't written - fix the issue above, then run `python scripts/settings_doc.py write`."
        )

    subprocess.run(["git", "init", "-q"], check=True)

    print(f"\n{PROJECT_NAME} scaffolded.")
    print(
        "\nThis app is not servable at plain localhost - cross-subdomain session/CSRF cookies "
        f"need a real registrable domain. Before running docker compose, add to /etc/hosts:\n"
        f"  127.0.0.1 api.{DOMAIN} admin.{DOMAIN} auth.{DOMAIN}\n"
        "(or point real DNS at these subdomains if deploying to the real domain instead).\n"
    )

    if translation_files:
        file_list = "\n".join(f"  {path}" for path in translation_files)
        print(
            f"\n'languages' requested {', '.join(EXTRA_LANGUAGES)} beyond English - every string in "
            "this template is authored in English, so these need real translations before that "
            f"language ships:\n{file_list}\n"
            f"For the backend .po file, run `python manage.py makemessages -l {EXTRA_LANGUAGES[0]}` "
            "(repeat per language) inside the container as the project's own code grows strings to "
            "translate, then fill in msgstr and run `python manage.py compilemessages`.\n"
        )

    for warning in lock_warnings:
        print(f"\n{warning}\n")

    # Last, so everything above is on screen before setup.sh prompts for .env (it copies defaults without a tty).
    subprocess.run(["bash", "scripts/setup.sh"], check=True)

    # After setup.sh's prompts, so it is the last thing on screen.
    print(f"\n{launch_checklist()}\n")


if __name__ == "__main__":
    main()
