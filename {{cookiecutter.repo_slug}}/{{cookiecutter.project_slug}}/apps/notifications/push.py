"""The push services' credentials, from the environment. A service is on once any of its own keys is set, so a
half-configured one is refused at startup (isik.E014) rather than quietly sending nothing."""


def push_credentials(
    *, apns_team_id, apns_key_id, apns_key, apns_keys, apns_topic, fcm_credentials, web_vapid_key, web_subject
):
    """`apns_keys` is {environment: (key_id, key)}: a key of its own for sandbox and production builds."""
    credentials = {}
    # A .p8 key is PEM: a literal \n stands for a line break, as the OAuth signing key's does.
    keys = {
        environment: {"KEY_ID": key_id, "KEY": key.replace("\\n", "\n")}
        for environment, (key_id, key) in apns_keys.items()
        if key_id or key
    }
    if apns_team_id or apns_key_id or apns_key or keys:
        credentials["APNS"] = {"TEAM_ID": apns_team_id, "TOPIC": apns_topic}
        # Both forms set together is isik's to refuse at startup, so each is passed as it was set.
        if apns_key_id or apns_key or not keys:
            credentials["APNS"] |= {"KEY_ID": apns_key_id, "KEY": apns_key.replace("\\n", "\n")}
        if keys:
            credentials["APNS"]["KEYS"] = keys
    if fcm_credentials:
        credentials["FCM"] = {"CREDENTIALS": fcm_credentials}
    if web_vapid_key:
        credentials["WEB"] = {"VAPID_KEY": web_vapid_key.replace("\\n", "\n"), "SUBJECT": web_subject}
    return credentials
