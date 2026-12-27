from apps.common.api.viewsets import BaseModelViewSet
from apps.users.api.permissions.may_manage_email_domain_lists import MayManageEmailDomainLists
from apps.users.api.serializers.email_domain_list import EmailDomainListSerializer
from apps.users.models.email_domain_list import EmailDomainList


class EmailDomainListViewSet(BaseModelViewSet):
    """The email domains temporary addresses are known by: staff read the lists, holders of
    `users:manage:site_settings` change them."""

    model = EmailDomainList
    endpoint = "email-domain-lists"
    serializer_class = EmailDomainListSerializer
    permission_classes = [MayManageEmailDomainLists]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]
    search_fields = ["name"]
    ordering_fields = ["name", "created_at"]
    ordering = ["name"]
    precondition_read_actions = ("retrieve",)
