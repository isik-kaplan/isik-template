from django.conf import settings
from django.contrib.auth.hashers import make_password
from django.contrib.auth.models import AbstractUser, UserManager, _user_has_module_perms, _user_has_perm
from django.contrib.auth.validators import UnicodeUsernameValidator
from django.db import models
from django.db.models.functions import Now
from django.utils.translation import gettext_lazy as _
from isik.django.apps.accounts.bases import DeletableAccount
from isik.django.apps.common.db import if_unset, redeclare, track_events
{%- if cookiecutter.offline != "excluded" %}
from isik.django.apps.sync.declarations import syncs
{%- endif %}

from apps.common.models.base import BaseModel
from apps.users.permissions import Permission


def language_choices():
    return settings.LANGUAGES


class AddressedUserManager(UserManager):
    """Django's, keyed on the address: its own refuses any user without a username."""

    def _create_user_object(self, username, email, password, **extra_fields):
        if not email:
            raise ValueError("The given email must be set")
        username = self.model.normalize_username(username) if username else None
        user = self.model(username=username, email=self.normalize_email(email), **extra_fields)
        user.password = make_password(password)
        return user

    def create_user(self, email, password=None, **extra_fields):
        return super().create_user(extra_fields.pop("username", None), email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        return super().create_superuser(extra_fields.pop("username", None), email, password, **extra_fields)


# Left out of the history, which would keep more about a birthday than the account does.
AGE_FIELDS = ("age_checked_on", "age_checked_against", "age_asked_from")


{% if cookiecutter.offline != "excluded" -%}
@syncs("profile", scope="id", kind="user", viewset="apps.users.api.viewsets.profile.ProfileViewSet")
{% endif -%}
# Signing in moves last_login every time: in the history that is noise, and the sessions list shows it anyway.
@track_events(exclude=["last_login", "last_used_on", "time_zone", "inactivity_warning", *AGE_FIELDS, "updated_at"])
class User(DeletableAccount, AbstractUser, BaseModel):
    # Written beneath whatever page is open on the account, so they move neither updated_at nor the ETag.
    BOOKKEEPING_FIELDS = ("last_used_on", "time_zone", "inactivity_warning", *AGE_FIELDS)

    password = redeclare(
        AbstractUser.password,
        help_text="A hash of this person's password, never the password itself.",
        db_comment="Django's algorithm$iterations$salt$hash; starts with ! when no password can sign in.",
    )
    last_login = redeclare(
        AbstractUser.last_login,
        help_text="When this person last signed in, or empty if they never have.",
        db_comment="Moved by Django's user_logged_in signal; null until the first sign-in.",
    )
    first_name = redeclare(
        AbstractUser.first_name,
        help_text="The person's given name. Whether signup asks for one is the project's name requirement.",
        db_comment="Free text, never used to sign in.",
    )
    last_name = redeclare(
        AbstractUser.last_name,
        help_text="The person's family name. Whether signup asks for one is the project's name requirement.",
        db_comment="Free text, never used to sign in.",
    )
    # Django's help texts already say what these grant; the comments add what this project does with them.
    is_superuser = redeclare(
        AbstractUser.is_superuser,
        help_text=if_unset("Whether this person holds every permission without being given each."),
        db_comment="Every permission, and sign-in under every login policy; only a superuser makes another.",
    )
    is_staff = redeclare(
        AbstractUser.is_staff,
        help_text=if_unset("Whether this person may enter the admin site."),
        db_comment="Admin and staff pages, every account readable outside a token, and the staff login policy.",
    )
    is_active = redeclare(
        AbstractUser.is_active,
        help_text=if_unset("Whether this account may sign in."),
        db_comment="False shuts the account out, sessions and tokens too; an anonymized account is left False.",
    )
    # created_at, from BaseModel and set by the database, already says when the account was made.
    date_joined = None
    email = models.EmailField(
        verbose_name=_("email"),
        unique=True,
        help_text="The address this user signs in with and is written to at.",
        db_comment="The identifier: unique, and never absent.",
    )
    # Null, not blank, for no handle: many people may have none, and an empty string is unique once.
    username = models.CharField(
        verbose_name=_("username"),
        max_length=150,
        unique=True,
        null=True,
        blank=True,
        validators=[UnicodeUsernameValidator()],
        error_messages={"unique": "A user with that username already exists."},
        help_text="A handle this user chose, or empty if they have none.",
        db_comment="Optional and unique; null for no handle. Never derived from the name or the address.",
    )
{%- if cookiecutter.phone != "excluded" %}
    # Null, not blank, for no number, as with the handle. allauth reads and writes it through AccountAdapter.
    phone = models.CharField(
        verbose_name=_("phone"),
        max_length=16,
        unique=True,
        null=True,
        blank=True,
        help_text="This user's phone number, or empty if they have none.",
        db_comment="E.164, as allauth's phone field accepts it; unique, null for no number.",
    )
    phone_verified = models.BooleanField(
        verbose_name=_("phone verified"),
        default=False,
        help_text="Whether this user proved the phone number is theirs with a code sent to it.",
        db_comment="Set by allauth's phone verification; a changed number starts unverified again.",
    )
{%- endif %}
    # The derived CHECK is still a fixed list in the migration: changing LANGUAGES needs a new migration.
    language = models.CharField(
        verbose_name=_("language"),
        max_length=15,
        choices=language_choices,
        blank=True,
        default="",
        help_text="The language this user chose for the interface, or blank to follow their browser's.",
        db_comment="A code from settings.LANGUAGES, or empty for no preference: Accept-Language decides then.",
    )
    # Never empty: an account from before this column counts from the day it was added.
    last_used_on = models.DateField(
        verbose_name=_("last used on"),
        db_default=Now(),
        editable=False,
        help_text="The last day this person used their account, however they got in.",
        db_comment="Moved by any session or token, once a day. Starts as the day the row, or this column, was made.",
    )
    time_zone = models.CharField(
        verbose_name=_("time zone"),
        max_length=64,
        blank=True,
        default="",
        editable=False,
        help_text="The time zone of the device they last used, or blank if none said.",
        db_comment="An IANA name such as Europe/Berlin, from X-Time-Zone, for the times in their mail. Empty: UTC.",
    )
    inactivity_warning = models.UUIDField(
        verbose_name=_("inactivity warning"),
        null=True,
        blank=True,
        editable=False,
        help_text="The notice warning them that their unused account will be deleted, or empty.",
        db_comment="A notifications_notice id. Not a key: notices are pruned. Null once they use the account again.",
    )
    # Never the birth date: these answer every question the project asks of it (apps/users/age.py).
    age_checked_on = models.DateField(
        verbose_name=_("age checked on"),
        null=True,
        blank=True,
        editable=False,
        help_text="The day this person gave a birth date old enough for an account, or empty.",
        db_comment="With age_checked_against, how old they are at least today. Null: never checked.",
    )
    age_checked_against = models.PositiveSmallIntegerField(
        verbose_name=_("age checked against"),
        null=True,
        blank=True,
        editable=False,
        help_text="The youngest age for an account on that day, which they had reached, or empty.",
        db_comment="ACCOUNTS__MINIMUM_AGE as it was then. Not their age. Null: never checked.",
    )
    age_asked_from = models.DateField(
        verbose_name=_("age asked from"),
        null=True,
        blank=True,
        editable=False,
        help_text="The day from which this account opens only once its person gives a birth date, or empty.",
        db_comment="The day it was made, if made without an answer; else the day staff chose. Null once answered.",
    )

    objects = AddressedUserManager()

    USERNAME_FIELD = "email"
    # AbstractUser lists email here, which auth.E002 refuses once it is the identifier.
{%- if cookiecutter.phone == "required" %}
    # So createsuperuser asks while numbers are on: allauth turns away a login by an account with no number.
    REQUIRED_FIELDS = ["phone"] if settings.PHONE == "required" else []
{%- else %}
    REQUIRED_FIELDS = []
{%- endif %}

    groups = redeclare(AbstractUser.groups, to="users.Group", through="users.UserGroup")
    user_permissions = redeclare(AbstractUser.user_permissions, through="users.UserPermission")
    labels = models.ManyToManyField(
        "users.Label",
        through="users.UserLabel",
        through_fields=("user", "label"),
        related_name="+",
        blank=True,
        verbose_name=_("labels"),
        help_text="What staff marked this account with. It changes nothing about the account.",
    )

    # The write version covers grants too, so a stale page can't quietly undo an admin grant.
{%- if cookiecutter.profile_photo != "excluded" %}
    concurrency_relations = ("groups", "user_permissions", "labels", "photo")
{%- else %}
    concurrency_relations = ("groups", "user_permissions", "labels")
{%- endif %}

    class Meta(AbstractUser.Meta):
        swappable = "AUTH_USER_MODEL"
        db_table = "users_user"

    def save(self, **kwargs):
        # allauth and forms write "" for no handle.
        self.username = self.username or None
{%- if cookiecutter.phone != "excluded" %}
        self.phone = self.phone or None
{%- endif %}
        super().save(**kwargs)

    @property
    def acting_through_a_token(self):
        return getattr(self, "token_scopes", None) is not None

    @property
    def may_see_every_account(self):
        """A token counts only the permission: staff is a rank, never delegated."""
        if self.has_perm(Permission.USERS_MANAGE_USER):
            return True
        return self.is_staff and not self.acting_through_a_token

    def has_perm(self, perm, obj=None):
        """Without Django's superuser shortcut for a token: a token holds only its scopes."""
        if self.acting_through_a_token:
            return self.is_active and _user_has_perm(self, perm, obj)
        return super().has_perm(perm, obj)

    def has_module_perms(self, app_label):
        if self.acting_through_a_token:
            return self.is_active and _user_has_module_perms(self, app_label)
        return super().has_module_perms(app_label)
