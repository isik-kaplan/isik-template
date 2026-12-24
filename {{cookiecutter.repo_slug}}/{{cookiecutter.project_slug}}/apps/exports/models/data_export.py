from django.utils.translation import gettext_lazy as _
from isik.django.apps.exports.bases import AbstractDataExport


class DataExport(AbstractDataExport):
    """One copy of a person's data, for them alone to download while it is kept."""

    class Meta(AbstractDataExport.Meta):
        db_table = "exports_data_export"
        verbose_name = _("data export")
        verbose_name_plural = _("data exports")
