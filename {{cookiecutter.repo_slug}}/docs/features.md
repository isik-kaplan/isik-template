{%- set users_webhooks = cookiecutter.webhooks == "users" -%}
# Features and settings

A **feature** is something a person is granted beyond the basics: by staff, as a trial with an end{% if cookiecutter.billing != "excluded" %}, or by a [store
subscription](billing.md){% endif %}. A **setting** is a value a person chooses, which staff can force. An **effect** is a value that follows from
the features somebody holds, which staff tune.

Built on isik's features app, its tables this project's own in `apps/features/models/`. Everything is declared in
`apps/features/declarations.py`.

## Where people meet them

- The profile's **Settings** tab lists what a person has and may choose.
- The admin's **Features** lists the declared features, who holds each, and what each changes.
- A person's page in the admin grants and revokes their features, and forces or releases their settings.

Staff read all of it. Changing any of it takes `features:grant:feature` and a fresh proof.

## Adding a feature

Declare it, and check it where the thing it opens is served:

```python
# apps/features/declarations.py
REPORTS = declare_feature("reports", label=_("Reports"), description=_("Download reports of your activity."))
```

```python
from isik.django.apps.features.drf import HasFeature
from rest_framework.permissions import IsAuthenticated

from apps.features.declarations import REPORTS


class ReportViewSet(BaseModelViewSet):
    model = Report
    endpoint = "reports"
    permission_classes = [IsAuthenticated, HasFeature(REPORTS)]
```

`migrate` writes its row. Grant it from code, as a trial say, with an end:

```python
from isik.django.apps.features.operations import grant

grant(user, REPORTS, source="trial", expires_at=timezone.now() + timedelta(days=14))
```

Grants are a ledger: revoked, never edited or deleted. A feature that unlocks no setting must be checked where its module
loads, or `isik.E017` refuses it: `requires_feature(REPORTS)` or `HasFeature(REPORTS)` do, and a bare `has_feature()` in a
serializer or helper needs `checks_feature(REPORTS)` beside it.

## Adding a setting

```python
declare_setting(
    "digest_day",
    models.PositiveSmallIntegerField(validators=[MaxValueValidator(6)]),
    default=0,
    label=_("Digest day"),
    description=_("The day your weekly digest is sent, Monday being 0."),
)
```

Each setting is a column on `UserOverrides`, so adding one is a migration. Read it with
`effective(user, "digest_day").value`. The project's own:

{% if cookiecutter.personal_access_tokens != "excluded" -%}
- `token_lifetime_days`: the most days a new personal access token may work for. Empty, the default, is no limit, so one
  may never expire.
{% endif -%}
- `two_factor_required`: keeps the last second factor from being removed. Changing it asks for a fresh proof.

**Staff force a setting** with `force_setting(user, name, value, source=STAFF, reason=...)`, which is what the admin
calls. The person's own value is kept for `release_setting(...)`, and they see the reason. Who forced what, when and why
is `UserOverrides`' history.

## Effects: what a feature changes

An effect is a model of values, with one row per feature and a baseline row for holding nothing. A column left empty
inherits the baseline, and a person's value combines the features they hold.
{%- if users_webhooks %} `WebhookLimits`
(`apps/notifications/models/webhook_limits.py`) is one: how many webhook endpoints a person may register.
{%- endif %}

```python
from isik.django.apps.common.db import track_events
from isik.django.apps.features.effects import AbstractFeatureEffect, Combine, effect_field


@track_events()
class ReportLimits(AbstractFeatureEffect):
    """How many reports a person may keep, by the features they hold."""

    kept = effect_field(
        models.PositiveIntegerField(
            help_text=_("How many reports a person may keep."),
            db_comment="How many reports a holder of the feature may keep. Null leaves it as it is.",
            verbose_name=_("reports kept"),
        ),
        baseline=3,
        combine=Combine.MAX,
    )

    class Meta(AbstractFeatureEffect.Meta):
        db_table = "reports_report_limits"
        verbose_name = _("report limits")
        verbose_name_plural = _("report limits")
```

`ReportLimits.for_holder(user)["kept"]` answers for a person. Staff set the values on the feature's page in the admin,
and the baseline's on the **Everyone** page, with no release, and a change reaches everybody it is for at once. They can also mark a feature **offered**,
which lets anybody read what it gives at `/v0/feature-summaries/<name>/`, for a pricing page.

## For clients

- `/v0/features/` lists what the signed-in person holds, and `/v0/users/me/feature-effects/` their values.
- `/v0/settings/` lists each setting with its value and why it is that value, and takes a change under the version it
  read (`If-Match`).

## Watch out for

- A grant ending changes things with no write, so a sweep says so: one runs at the next boundary a grant has
  (`SWEEP: "next_boundary"`), with beat running it hourly as a backstop.
- A feature never stands in for a [permission](permissions.md). Check both where both matter.
- Deleting a person erases their grants and settings, with their history, in the same transaction.
