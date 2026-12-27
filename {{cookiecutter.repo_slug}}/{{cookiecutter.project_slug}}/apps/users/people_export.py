"""People as a spreadsheet: what of each account may be exported, and the task that writes the file.

The rows are the People page's, so whatever its filters and search find is what comes out. A column a project adds goes
in COLUMNS or RELATED; passwords, secrets and age checks are left out on purpose."""

from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from isik.django.apps.notifications.kinds import raise_notice
from isik.django.apps.tasks.declarations import PER_PERSON, STARTER_ONLY, Bounds
from isik.django.tabular import Column, Related, declare_table, table_task
from isik.django.tabular_drf import viewset_rows

from apps.notifications.kinds import PEOPLE_EXPORT
from apps.users import names, site_decides
from apps.users.models.user import User
from apps.users.permissions import Permission


NAME = "people.export"
PERSON, ACCOUNT, DATES = _("Person"), _("Account"), _("Dates")
# Past these, the rest of somebody's rows share one last column.
MOST = 20
SEPARATOR = "; "
READY, FAILED = PEOPLE_EXPORT.variants


def _email_confirmed(user):
    return any(address.primary and address.verified for address in user.emailaddress_set.all())


def _second_factor(user):
    return bool(user.authenticator_set.all())


def _added_by(labelling):
    return names.label(labelling.added_by) if labelling.added_by else ""


COLUMNS = [
    Column("name", _("Name"), value=User.get_full_name, group=PERSON),
    Column("username", _("Username"), group=PERSON),
    Column("email", _("Email"), group=PERSON),
    Column(
        "email_confirmed",
        _("Email confirmed"),
        value=_email_confirmed,
        prefetch_related=("emailaddress_set",),
        group=PERSON,
    ),
{%- if cookiecutter.phone != "excluded" %}
    Column("phone", _("Phone"), group=PERSON),
    Column("phone_verified", _("Phone confirmed"), group=PERSON),
{%- endif %}
    Column("language", _("Language"), value=User.get_language_display, group=PERSON),
    Column("is_active", _("May sign in"), group=ACCOUNT),
    Column("is_staff", _("Staff"), group=ACCOUNT),
    Column("is_superuser", _("Superuser"), group=ACCOUNT),
    Column(
        "second_factor",
        _("Two-factor authentication"),
        value=_second_factor,
        prefetch_related=("authenticator_set",),
        group=ACCOUNT,
    ),
    Column("created_at", _("Joined"), group=DATES),
    Column("last_login", _("Last login"), group=DATES),
    Column("last_used_on", _("Last used"), group=DATES),
]
# What somebody may have several of, oldest first.
RELATED = [
    Related(
        "memberships",
        _("Group"),
        fields=[Column("group__name", _("name")), Column("created_at", _("since"))],
        main="group__name",
        separator=SEPARATOR,
        most=MOST,
        queryset=lambda: User.memberships.rel.related_model.objects.order_by("created_at"),
        group=_("Groups"),
    ),
    Related(
        "labellings",
        _("Label"),
        fields=[
            Column("label__name", _("name")),
            Column("added_by", _("added by"), value=_added_by, select_related=("added_by",)),
            Column("created_at", _("added on")),
        ],
        main="label__name",
        separator=SEPARATOR,
        most=MOST,
        queryset=lambda: User.labellings.rel.related_model.objects.order_by("created_at"),
        group=_("Labels"),
    ),
{%- if cookiecutter.legal_documents != "excluded" %}
    Related(
        "acceptances",
        _("Document"),
        fields=[
            Column(
                "document",
                _("name"),
                value=lambda acceptance: acceptance.text.version.document.title,
                select_related=("text__version__document",),
            ),
            Column("text__version__label", _("version")),
            Column("accepted_at", _("agreed on")),
        ],
        main="document",
        separator=SEPARATOR,
        most=MOST,
        queryset=lambda: User.acceptances.rel.related_model.objects.order_by("accepted_at"),
        group=_("Documents"),
    ),
{%- endif %}
]

PEOPLE = declare_table(
    "people",
    model=User,
    title=_("People"),
    columns=[*COLUMNS, *RELATED],
    rows=viewset_rows("apps.users.api.viewsets.user.UserViewSet"),
    # How often a run says how far it is, and may be stopped.
    chunk_size=500,
)


def may_export(user, kwargs):
    """Whoever sees only their own account would export that alone, and never know why."""
    return site_decides.people_export() and user.may_see_every_account


def _tell(variant, run):
    until = run.file_expires_at
    raise_notice(
        PEOPLE_EXPORT,
        variant=variant,
        snapshot={
            "user": run.person_id,
            "until": until.date().isoformat() if until else None,
            "page": f"{settings.ADMIN_ORIGIN}/people/exports",
        },
    )


def tell_it_is_ready(run):
    _tell(READY, run)


def tell_it_failed(run):
    _tell(FAILED, run)


def _filename(run):
    return f"people-{timezone.localdate(run.created_at):%Y-%m-%d}.csv"


def _language(user):
    return user.language if user else None


def _days(count):
    return None if count is None else timedelta(days=count)


table_task(
    NAME,
    PEOPLE,
    title=_("Export people"),
    description=_("Writes a spreadsheet of the people the filters found, for whoever asked for it alone."),
    secret=[],
    filename=_filename,
    language=_language,
    may_start=Permission.USERS_EXPORT_PEOPLE,
    may_start_if=may_export,
    may_download=STARTER_ONLY,
    one_at_a_time=PER_PERSON,
    keep_files_for=_days(settings.PEOPLE_EXPORT_KEEP_DAYS),
    keep_files_for_bounds=Bounds(_days(settings.PEOPLE_EXPORT_LEAST_DAYS), _days(settings.PEOPLE_EXPORT_MOST_DAYS)),
    # Who exported whom outlasts any clean-up.
    keep_run_forever=True,
    on_done=tell_it_is_ready,
    on_failed=tell_it_failed,
)
