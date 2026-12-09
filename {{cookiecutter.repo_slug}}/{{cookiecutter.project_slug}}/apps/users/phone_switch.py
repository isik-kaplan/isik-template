"""What accounts do with phone numbers while ACCOUNTS__PHONE__ENABLED is on or off. Imported by settings, so it
imports nothing of Django."""


def phone_settings(requirement, *, enabled, login_methods):
    """The settings that follow from the generated `requirement` (optional or required) and the switch: off,
    accounts are as in a project generated without numbers."""
    phone = requirement if enabled else "none"
    # allauth refuses phone as a login method unless signup requires one.
    methods = login_methods | {"phone"} if phone == "required" else login_methods
    asked = {"required": ["phone*"], "optional": ["phone"]}.get(phone, [])
    return {
        "PHONE_ENABLED": enabled,
        "PHONE": phone,
        "ACCOUNT_LOGIN_METHODS": methods,
        # The handle is listed optional under every requirement, so the API schema never changes;
        # apps.users.signup_form applies the requirement. Unlisted, allauth would drop the field.
        "ACCOUNT_SIGNUP_FIELDS": ["email*", *asked, "username", "password1*"],
    }
