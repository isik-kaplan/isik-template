import base64


def android_origins(fingerprints: str) -> frozenset[str]:
    """What Android signs a passkey with: the app's signing certificate, not a web origin."""
    origins = set()
    for fingerprint in fingerprints.split(","):
        digest = bytes.fromhex(fingerprint.strip().replace(":", ""))
        if digest:
            origins.add("android:apk-key-hash:" + base64.urlsafe_b64encode(digest).decode().rstrip("="))
    return frozenset(origins)
