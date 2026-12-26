from rest_framework import serializers

from apps.users.people_search import people_matching


class AudienceField(serializers.DictField):
    """The People page's filters, each with its values."""

    child = serializers.ListField(child=serializers.CharField(), allow_empty=False)

    def run_validation(self, data=serializers.empty):
        audience = super().run_validation(data)
        people_matching(audience)
        return audience
