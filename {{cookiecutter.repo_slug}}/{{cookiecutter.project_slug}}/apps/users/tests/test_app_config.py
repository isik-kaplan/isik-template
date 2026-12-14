from django.apps import apps


def test_ready_imports_what_only_it_imports():
    """Startup ran it already; a second run imports the same modules again, so a misspelled one fails here."""
    apps.get_app_config("users").ready()
