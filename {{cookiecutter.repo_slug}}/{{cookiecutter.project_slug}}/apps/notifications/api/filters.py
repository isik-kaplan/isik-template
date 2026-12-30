from django_filters import MultipleChoiceFilter
from django_filters.rest_framework import FilterSet

from apps.common.api.days import day_filters
from apps.notifications.topics import Topic, about


class InboxFilters(FilterSet):
    topic = MultipleChoiceFilter(
        choices=[(topic.value, topic.value) for topic in Topic],
        method="narrow_to_topics",
        help_text="Only the notifications about these.",
    )
    happened_from, happened_until = day_filters("created_at").values()

    def narrow_to_topics(self, items, name, topics):
        return about(items, topics)
