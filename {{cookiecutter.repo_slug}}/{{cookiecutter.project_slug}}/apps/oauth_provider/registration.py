from apps.users.site_decides import oauth_provider_mode


def may_register_applications(user):
    """No grant needed: an application reaches nobody until approved and consented to."""
    return oauth_provider_mode() != "off" and user.is_authenticated


def approved_on_registration():
    return oauth_provider_mode() == "auto"
