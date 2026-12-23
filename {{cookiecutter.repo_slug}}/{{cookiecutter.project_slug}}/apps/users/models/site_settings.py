from django.core.cache import cache
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.utils.translation import gettext_lazy as _
from isik.django.apps.common.db import track_events

from apps.common.models.base import BaseModel


@track_events()
class SiteSettings(BaseModel):
    """Runtime site-wide settings, one row (or none: `current()` returns defaults). `cached()` may lag a
    save by up to `CACHE_SECONDS` in a process with its own cache."""

    CACHE_KEY = "site_settings"
    CACHE_SECONDS = 5

    class LoginPolicy(models.TextChoices):
        """Who may still sign in: an ordered ladder for incidents, in declaration order."""

        EVERYONE = "everyone", _("Everyone")
        STAFF = "staff", _("Staff and superusers")
        SUPERUSERS = "superusers", _("Superusers only")

        @classmethod
        def admits(cls, policy, *, is_staff, is_superuser):
            ladder = [rung.value for rung in cls]
            held = cls.SUPERUSERS if is_superuser else cls.STAFF if is_staff else cls.EVERYONE
            return ladder.index(held.value) >= ladder.index(policy)

    class SignupPolicy(models.TextChoices):
        """Who may make an account. An invitation is what lets somebody in under INVITATIONS; CLOSED refuses it too."""

        OPEN = "open", _("Anybody")
        INVITATIONS = "invitations", _("Only the invited")
        CLOSED = "closed", _("Nobody")

    class TwoFactorRequirement(models.TextChoices):
        """Who must have a second factor, where MFA__REQUIRED is `site`."""

        OFF = "off", _("Nobody")
        SUPERUSERS = "superusers", _("Superusers")
        STAFF = "staff", _("Staff and superusers")
        EVERYONE = "everyone", _("Everyone")

    class ProviderMode(models.TextChoices):
        """Whether other apps sign people in here, where OAUTH_PROVIDER__MODE is `site`."""

        OFF = "off", _("Off")
        APPROVAL = "approval", _("Each app approved by a superuser")
        AUTO = "auto", _("Every app at once")

    login_policy = models.CharField(
        max_length=16,
        choices=LoginPolicy.choices,
        default=LoginPolicy.EVERYONE,
        verbose_name=_("who may sign in"),
        help_text=_("Raising it signs out everybody it no longer admits, straight away."),
        db_comment="Who may still sign in: everyone, staff (and superusers) or superusers only.",
    )
    signup_policy = models.CharField(
        max_length=16,
        choices=SignupPolicy.choices,
        default=SignupPolicy.OPEN,
        verbose_name=_("who may sign up"),
        help_text=_("By password or through a provider; the accounts already made are not touched."),
        db_comment="Who may make an account: anybody, only somebody an invitation lets in, or nobody.",
    )
    # Read only where the environment says `site` for them; otherwise it decides and these are not used.
    mfa_required = models.CharField(
        max_length=16,
        choices=TwoFactorRequirement.choices,
        default=TwoFactorRequirement.OFF,
        verbose_name=_("who must have two-factor authentication"),
        help_text=_("Until they set one up they reach nothing but its setup."),
        db_comment="Who must have a second factor, where MFA__REQUIRED is site: off, superusers, staff or everyone.",
    )
    mfa_required_from = models.DateField(
        null=True,
        blank=True,
        verbose_name=_("two-factor required from"),
        help_text=_("Before it, the people it covers are reminded; from it, they must have one. Empty: at once."),
        db_comment="The day the two-factor requirement starts, where MFA__REQUIRED is site; null for at once.",
    )
    mfa_pause_tokens = models.BooleanField(
        default=False,
        verbose_name=_("pause tokens without two-factor"),
        help_text=_("The tokens of somebody who must have a second factor and has none stop working until they do."),
        db_comment="Whether tokens of somebody missing a required second factor answer 403, under MFA__REQUIRED=site.",
    )
    self_deletion = models.BooleanField(
        default=True,
        verbose_name=_("people may delete their own account"),
        help_text=_("Off, staff holding users:delete:user still delete accounts from the admin."),
        db_comment="Whether people may delete their own account, where ACCOUNTS__SELF_DELETION is site.",
    )
    deletion_after_days = models.PositiveSmallIntegerField(
        default=14,
        validators=[MinValueValidator(1), MaxValueValidator(365)],
        verbose_name=_("days to change their mind"),
        help_text=_("Signing back in before then keeps the account."),
        db_comment="Days before a requested deletion happens, where ACCOUNTS__SELF_DELETION is site.",
    )
    oauth_provider_mode = models.CharField(
        max_length=16,
        choices=ProviderMode.choices,
        default=ProviderMode.OFF,
        verbose_name=_("other apps signing people in"),
        help_text=_("Off, no app signs anybody in here; the apps registered stay for when it comes back."),
        db_comment="Whether other apps sign people in, where OAUTH_PROVIDER__MODE is site: off, approval or auto.",
    )
    app_session_days = models.PositiveIntegerField(
        default=90,
        validators=[MaxValueValidator(3650)],
        verbose_name=_("days the app stays signed in unused"),
        help_text=_("Using the app renews it. 0 keeps it signed in until they sign out."),
        db_comment="Days the app stays signed in unused (0: until sign-out), where ACCOUNTS__APP_SESSION_DAYS is site.",
    )
    offered_languages = models.JSONField(
        null=True,
        blank=True,
        verbose_name=_("languages offered"),
        help_text=_("The languages people may see and pick; empty offers every one this build has."),
        db_comment="Language codes people may see and pick, null for all, where LANGUAGES__OFFERED is site.",
    )
    singleton = models.BooleanField(
        verbose_name=_("singleton"),
        default=True,
        editable=False,
        unique=True,
        help_text=_("Always true; it only keeps the settings to one row."),
        db_comment="Always true and unique, so the table can hold at most one row.",
    )

    class Meta:
        db_table = "users_site_settings"
        verbose_name = _("site settings")
        verbose_name_plural = _("site settings")
        constraints = [
            models.CheckConstraint(
                condition=models.Q(singleton=True),
                name="site_settings_singleton",
                violation_error_message=_("There is only one set of site settings; change that one instead."),
                violation_error_code="singleton",
            )
        ]

    def __str__(self):
        return str(self._meta.verbose_name)

    @classmethod
    def current(cls):
        return cls.objects.first() or cls()

    @classmethod
    def cached(cls):
        found = cache.get(cls.CACHE_KEY)
        if found is None:
            found = cls.current()
            cache.set(cls.CACHE_KEY, found, cls.CACHE_SECONDS)
        return found

    def save(self, **kwargs):
        super().save(**kwargs)
        # Again at commit: another thread may re-cache the old row before this write is visible.
        cache.delete(self.CACHE_KEY)
        transaction.on_commit(lambda: cache.delete(self.CACHE_KEY))
