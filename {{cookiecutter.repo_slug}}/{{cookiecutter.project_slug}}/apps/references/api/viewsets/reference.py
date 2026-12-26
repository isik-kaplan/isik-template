from isik.django.apps.common.db.richtext.references_drf import ReferenceViewSet as BaseReferenceViewSet


class ReferenceViewSet(BaseReferenceViewSet):
    """What the asking user may name in a rich text field: its kinds, a search of them, and each way to show one."""

    endpoint = "references"
    # The editor sends a long paste in parts of this size: typedLimit in packages/api/src/client.ts.
    typed_limit = 100
