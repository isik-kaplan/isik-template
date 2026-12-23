from rest_framework import serializers


class LanguagesSerializer(serializers.Serializer):
    offered = serializers.ListField(
        child=serializers.CharField(), help_text="The codes people may see and pick, in the catalog's order."
    )
    default = serializers.CharField(help_text="What everything falls back to; always among the offered.")
