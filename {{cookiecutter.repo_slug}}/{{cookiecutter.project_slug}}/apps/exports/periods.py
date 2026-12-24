"""ISIK["DJANGO"]["EXPORTS"]'s periods, asked each time: under `site`, staff may have changed them since the start."""

from datetime import timedelta

from apps.users.site_decides import data_export_every_days, data_export_keep_days


def every():
    return timedelta(days=data_export_every_days())


def keep_for():
    return timedelta(days=data_export_keep_days())
