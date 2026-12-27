"""The permission vocabulary. Names are `where:action:what`, the same strings as OAuth scopes."""

from isik.django.apps.permissions.declarations import (
    PermissionDeclaration,
    PermissionDeclarations,
    PermissionVocabulary,
)


class Permission(PermissionDeclarations):
    """The vocabulary. `Permission.FOO` is the string to pass to `has_perm`."""

    # Separate from granting rights, which is a higher trust.
    USERS_MANAGE_USER = PermissionDeclaration(
        "users:manage:user",
        label="See everybody's account, and activate or deactivate them",
        delegatable=True,
    )

    # Safe to delegate: you may grant only what you hold, and a token's scopes cap that.
    USERS_GRANT_RIGHTS = PermissionDeclaration(
        "users:grant:rights",
        label="Change what other people may do",
        delegatable=True,
        requires=("users:manage:user",),
    )

    # Deleting is for good. Non-delegatable: an application could empty the site. Needs the account to be seen.
    USERS_DELETE_USER = PermissionDeclaration(
        "users:delete:user",
        label="Delete other people's accounts",
        delegatable=False,
        requires=("users:manage:user",),
    )
{%- if cookiecutter.people_export != "excluded" %}

    # Everybody's details in one file that leaves the site. Non-delegatable: an application could take them all.
    USERS_EXPORT_PEOPLE = PermissionDeclaration(
        "users:export:people",
        label="Export people as a spreadsheet",
        delegatable=False,
    )
{%- endif %}
{%- if cookiecutter.data_export != "excluded" %}

    # Everything about somebody in one file, though only they can open it. Non-delegatable, like deleting.
    USERS_EXPORT_USER = PermissionDeclaration(
        "users:export:user",
        label="Have a copy of somebody's data prepared for them",
        delegatable=False,
        requires=("users:manage:user",),
    )
{%- endif %}

    # Raising who may sign in signs everybody else out. Non-delegatable: an application could lock the site.
    USERS_MANAGE_SITE_SETTINGS = PermissionDeclaration(
        "users:manage:site_settings",
        label="Change who may sign in",
        delegatable=False,
    )

    # Running a task now reaches everybody's data at once. Non-delegatable, like the settings.
    SCHEDULING_MANAGE_SCHEDULED_TASK = PermissionDeclaration(
        "scheduling:manage:scheduled_task",
        label="Pause, resume and run the scheduled tasks",
        delegatable=False,
    )

    # What ran names who started it and with what. Non-delegatable, like the tasks themselves.
    TASKS_VIEW_TASK_RUN = PermissionDeclaration(
        "tasks:view:task_run",
        label="See what ran in the background, and who started it",
        delegatable=False,
    )

    # Seeing is needed to choose what to stop. Starting a task is each task's own permission.
    TASKS_MANAGE_TASK = PermissionDeclaration(
        "tasks:manage:task",
        label="Stop background tasks, and choose which runs and files are kept",
        delegatable=False,
        requires=("tasks:view:task_run",),
    )

{%- if cookiecutter.legal_documents != "excluded" %}

    # What every signup agrees to. Non-delegatable: an application could rewrite the terms.
    DOCUMENTS_MANAGE_LEGAL = PermissionDeclaration(
        "documents:manage:legal",
        label="Draft, publish and delete versions of the legal documents",
        delegatable=False,
    )
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}

    # The libraries' images, which published pages show. Non-delegatable, like the documents that show them.
    ATTACHMENTS_MANAGE_ATTACHMENT = PermissionDeclaration(
        "attachments:manage:attachment",
        label="Upload, rename, move and delete the images in the attachment libraries",
        delegatable=False,
    )
{%- endif %}

    # Features change what somebody may use, and a forced setting overrides their own choice. Non-delegatable.
    FEATURES_GRANT_FEATURE = PermissionDeclaration(
        "features:grant:feature",
        label="Grant and revoke people's features, and force their settings",
        delegatable=False,
    )
{%- if cookiecutter.billing != "excluded" %}

    # Who pays, and for what. Non-delegatable: an application could read everybody's purchases.
    BILLING_VIEW_STORE_EVENT = PermissionDeclaration(
        "billing:view:store_event",
        label="See what the stores sent about people's purchases",
        delegatable=False,
    )

    # Handling an event grants and revokes features, so reading them isn't enough.
    BILLING_RETRY_STORE_EVENT = PermissionDeclaration(
        "billing:retry:store_event",
        label="Retry a store event that failed",
        delegatable=False,
        requires=("billing:view:store_event",),
    )
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}

    # Acting as anybody below you, for support. Non-delegatable: no application or token may ever hold it.
    USERS_IMPERSONATE_USER = PermissionDeclaration(
        "users:impersonate:user",
        label="Sign in as another person, for support",
        delegatable=False,
    )
{%- endif %}

    # Reaches everybody, and may override what they chose. Non-delegatable, like the settings.
    NOTIFICATIONS_MANAGE_NOTICE_POLICY = PermissionDeclaration(
        "notifications:manage:notice_policy",
        label="Change who gets each kind of notification, and where",
        delegatable=False,
    )

    # Writes to anybody. Non-delegatable. Whom it goes to is found by what accounts hold, so they must be readable.
    NOTIFICATIONS_SEND_ONE_OFF_NOTICE = PermissionDeclaration(
        "notifications:send:one_off_notice",
        label="Write one-off notices and send them to people",
        delegatable=False,
        requires=("users:manage:user",),
    )

    # Overrides what people turned off, so sending isn't enough.
    NOTIFICATIONS_FORCE_ONE_OFF_NOTICE = PermissionDeclaration(
        "notifications:force:one_off_notice",
        label="Send one-off notices to people who turned them off",
        delegatable=False,
        requires=("notifications:send:one_off_notice",),
    )
{%- if cookiecutter.webhooks == "staff" %}

    # Every notice the deployment sends goes where these point. Non-delegatable: an application could take them all.
    NOTIFICATIONS_MANAGE_WEBHOOK_ENDPOINT = PermissionDeclaration(
        "notifications:manage:webhook_endpoint",
        label="Register, change and retry the deployment's webhook endpoints",
        delegatable=False,
    )
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}

    # Brings somebody in by address; what it carries is capped by what the issuer may grant.
    INVITATIONS_ISSUE_INVITATION = PermissionDeclaration(
        "invitations:issue:invitation",
        label="Invite people by email, and withdraw their invitations",
        delegatable=True,
    )

    # A door anybody holding the link walks through. Non-delegatable: an application could open the site.
    INVITATIONS_ISSUE_PUBLIC_INVITATION = PermissionDeclaration(
        "invitations:issue:public_invitation",
        label="Make, change and revoke join links",
        delegatable=False,
    )
{%- endif %}


VOCABULARY = PermissionVocabulary(Permission.declared())
# The choices of every field taking a permission name.
PERMISSION_NAMES = sorted(VOCABULARY.by_name)
