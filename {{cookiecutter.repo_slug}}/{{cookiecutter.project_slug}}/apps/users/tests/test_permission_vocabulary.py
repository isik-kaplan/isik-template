from apps.users.permissions import Permission


def test_the_live_vocabulary_declares_what_exists_today():
    assert set(Permission.declared()) == {
        "users:manage:user",
        "users:grant:rights",
        "users:delete:user",
{%- if cookiecutter.people_export != "excluded" %}
        "users:export:people",
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
        "users:export:user",
{%- endif %}
        "users:manage:site_settings",
        "scheduling:manage:scheduled_task",
        "tasks:view:task_run",
        "tasks:manage:task",
        "notifications:force:one_off_notice",
        "notifications:manage:notice_policy",
        "notifications:send:one_off_notice",
{%- if cookiecutter.legal_documents != "excluded" %}
        "documents:manage:legal",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "attachments:manage:attachment",
{%- endif %}
        "features:grant:feature",
{%- if cookiecutter.billing != "excluded" %}
        "billing:view:store_event",
        "billing:retry:store_event",
{%- endif %}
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
    assert Permission.TASKS_MANAGE_TASK.requires == ("tasks:view:task_run",)
{%- if cookiecutter.data_export != "excluded" %}
    assert Permission.USERS_EXPORT_USER.requires == ("users:manage:user",)
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
    assert Permission.BILLING_RETRY_STORE_EVENT.requires == ("billing:view:store_event",)
{%- endif %}
    # Who may sign in, a task over everybody's data, what signup agrees to and where every notice goes stay with
    # people, never a token.
    assert [str(declaration) for declaration in Permission.declared() if not declaration.delegatable] == [
        "users:delete:user",
{%- if cookiecutter.people_export != "excluded" %}
        "users:export:people",
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}
        "users:export:user",
{%- endif %}
        "users:manage:site_settings",
        "scheduling:manage:scheduled_task",
        "tasks:view:task_run",
        "tasks:manage:task",
{%- if cookiecutter.legal_documents != "excluded" %}
        "documents:manage:legal",
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "attachments:manage:attachment",
{%- endif %}
        "features:grant:feature",
{%- if cookiecutter.billing != "excluded" %}
        "billing:view:store_event",
        "billing:retry:store_event",
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
        "users:impersonate:user",
{%- endif %}
        "notifications:manage:notice_policy",
        "notifications:send:one_off_notice",
        "notifications:force:one_off_notice",
{%- if cookiecutter.webhooks == "staff" %}
        "notifications:manage:webhook_endpoint",
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
        "invitations:issue:public_invitation",
{%- endif %}
    ]
