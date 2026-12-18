from apps.users.permissions import Permission


def test_the_live_vocabulary_declares_what_exists_today():
    assert set(Permission.declared()) == {
        "users:manage:user",
        "users:grant:rights",
        "users:delete:user",
        "users:manage:site_settings",
        "scheduling:manage:scheduled_task",
{%- if cookiecutter.legal_documents != "excluded" %}
        "documents:manage:legal",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "attachments:manage:attachment",
{%- endif %}
        "features:grant:feature",
{%- if cookiecutter.webhooks == "staff" %}
        "notifications:manage:webhook_endpoint",
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
        "users:impersonate:user",
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
        "invitations:issue:invitation",
        "invitations:issue:public_invitation",
{%- endif %}
    }
    assert Permission.USERS_GRANT_RIGHTS.requires == ("users:manage:user",)
    assert Permission.USERS_DELETE_USER.requires == ("users:manage:user",)
    # Who may sign in, a task over everybody's data, what signup agrees to and where every notice goes stay with
    # people, never a token.
    assert [str(declaration) for declaration in Permission.declared() if not declaration.delegatable] == [
        "users:delete:user",
        "users:manage:site_settings",
        "scheduling:manage:scheduled_task",
{%- if cookiecutter.legal_documents != "excluded" %}
        "documents:manage:legal",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "attachments:manage:attachment",
{%- endif %}
        "features:grant:feature",
{%- if cookiecutter.impersonation != "excluded" %}
        "users:impersonate:user",
{%- endif %}
{%- if cookiecutter.webhooks == "staff" %}
        "notifications:manage:webhook_endpoint",
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
        "invitations:issue:public_invitation",
{%- endif %}
    ]
