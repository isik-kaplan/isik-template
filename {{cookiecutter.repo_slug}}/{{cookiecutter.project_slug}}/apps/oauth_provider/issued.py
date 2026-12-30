"""How DOT makes what it hands out."""

from oauth2_provider.generators import BaseHashGenerator

from apps.common.issued_tokens import issue


def access_token(request):
    return issue("oat")


def refresh_token(request):
    return issue("ort")


class ClientSecret(BaseHashGenerator):
    def hash(self):
        return issue("ocs")
