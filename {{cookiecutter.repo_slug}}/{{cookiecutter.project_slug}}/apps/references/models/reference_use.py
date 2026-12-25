from django.utils.translation import gettext_lazy as _
from isik.django.apps.references import bases


class ReferenceUse(bases.AbstractReferenceUse):
    class Meta(bases.AbstractReferenceUse.Meta):
        db_table = "references_reference_use"
        verbose_name = _("reference use")
        verbose_name_plural = _("reference uses")
