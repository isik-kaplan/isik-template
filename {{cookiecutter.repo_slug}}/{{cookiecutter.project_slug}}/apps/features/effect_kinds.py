from django.contrib.postgres.fields import ArrayField
from django.db import models


KINDS = ("boolean", "list", "integer", "number", "text")


def kind_of(field):
    """What an editor shows for a column: a switch, a list, a whole number, a number, or text."""
    if isinstance(field, models.BooleanField):
        return "boolean"
    if isinstance(field, ArrayField):
        return "list"
    if isinstance(field, models.IntegerField):
        return "integer"
    if isinstance(field, models.DecimalField | models.FloatField):
        return "number"
    return "text"
