from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from apps.common.api.serializers import BaseModelSerializer
from apps.users.models.email_domain_list import EmailDomainList
from apps.users.tasks.email_domain_lists import refresh_email_domain_list
from apps.users.temporary_emails import parse


class EmailDomainListSerializer(BaseModelSerializer):
    """Email domains staff refuse or always allow: `text`, a domain a line, or `url`, read every day."""

    class Meta:
        model = EmailDomainList
        fields = [
            "id",
            "name",
            "effect",
            "url",
            "text",
            "domain_count",
            "fetched_at",
            "problem",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["domain_count", "fetched_at", "problem"]

    def validate_url(self, url):
        if url and not url.startswith("https://"):
            raise serializers.ValidationError(_("The link must start with https://."))
        return url

    def validate_text(self, text):
        _domains, wrong = parse(text)
        if wrong:
            raise serializers.ValidationError(
                _("These lines are not domains: %(lines)s") % {"lines": ", ".join(line[:80] for line in wrong[:3])}
            )
        return text

    def validate(self, attrs):
        held = self.instance or EmailDomainList()
        url, text = attrs.get("url", held.url), attrs.get("text", held.text)
        if url and text:
            raise serializers.ValidationError(_("A list is typed in or read from a link, not both."))
        if not url and not parse(text)[0]:
            raise serializers.ValidationError(_("Enter at least one domain, or a link."))
        return attrs

    def create(self, validated_data):
        return self._put_in_force(super().create(validated_data))

    def update(self, instance, validated_data):
        was = instance.url
        return self._put_in_force(super().update(instance, validated_data), was=was)

    def _put_in_force(self, found, was=None):
        if not found.url:
            found.hold(parse(found.text)[0])
            found.fetched_at, found.problem = None, ""
        elif found.url != was:
            # Another link's domains are not this one's: none until it is read, a moment from now.
            found.hold([])
            found.fetched_at, found.problem = None, ""
            refresh_email_domain_list.delay(str(found.pk))
        else:
            return found
        found.save()
        return found
