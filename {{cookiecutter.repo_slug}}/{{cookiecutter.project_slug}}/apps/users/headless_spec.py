"""allauth's description of its API, with paths matching the routes apps/users/headless_urls.py mounts.

allauth checks every documented path against the routes and drops the ones nothing answers, so a path
still carrying v1/ would leave its API undocumented. Only the step that roots the paths is replaced,
for allauth's served document and the frontend's alike; it has no public seam.
"""

import re

from allauth.headless.spec.internal import schema


# What allauth puts under each client; v0/ versions this API already.
ALLAUTH_VERSION = "v1/"
# Most paths are templated over the client; the few only one client has name it.
VERSIONED = re.compile(r"/(\{client\}|browser|app)/" + re.escape(ALLAUTH_VERSION))

{%- if cookiecutter.social_login != "excluded" %}

# This project's own routes among allauth's, for the app alone: reauthentication/urls.py, apple_in_browser/urls.py.
OWN_PATHS = {
    "/_allauth/app/v1/auth/provider/reauthenticate/nonce": {
        "post": {
            "tags": ["Authentication: Account"],
            "summary": "Ask to prove it with a provider token",
            "description": "The nonce the phone's sheet signs into its token, good for one try.",
            "security": [{"SessionToken": []}],
            "responses": {
                "200": {
                    "description": "The nonce.",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "status": {"type": "integer"},
                                    "data": {"type": "object", "properties": {"nonce": {"type": "string"}}},
                                },
                            }
                        }
                    },
                }
            },
        }
    },
    "/_allauth/app/v1/auth/provider/reauthenticate/token": {
        "post": {
            "tags": ["Authentication: Account"],
            "summary": "Prove it with a provider token",
            "description": "Proves it with a token from the phone's own Apple sheet, carrying the nonce asked for.",
            "security": [{"SessionToken": []}],
            "requestBody": {"$ref": "#/components/requestBodies/ProviderToken"},
            "responses": {
                "200": {"$ref": "#/components/responses/Authenticated"},
                "400": {
                    "description": "The token proves nothing.",
                    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/ErrorResponse"}}},
                },
            },
        }
    },
    "/_allauth/app/v1/auth/provider/apple/token": {
        "post": {
            "tags": ["Authentication: Providers"],
            "summary": "Collect the token Apple answered the browser with",
            "description": "For Android, which has no Apple sheet: the token, once, to sign in or connect with.",
            "requestBody": {
                "required": True,
                "content": {
                    "application/json": {
                        "schema": {
                            "type": "object",
                            "properties": {
                                "secret": {"type": "string", "description": "What the state is the digest of."},
                                "code": {"type": "string", "description": "What the browser brought back."},
                            },
                            "required": ["secret", "code"],
                        }
                    }
                },
            },
            "responses": {
                "200": {
                    "description": "The token.",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "properties": {
                                    "status": {"type": "integer"},
                                    "data": {"type": "object", "properties": {"id_token": {"type": "string"}}},
                                },
                            }
                        }
                    },
                },
                "400": {
                    "description": "Something is missing.",
                    "content": {"application/json": {"schema": {"$ref": "#/components/schemas/ErrorResponse"}}},
                },
                "404": {"description": "No such answer, or it was collected already or asked for otherwise."},
            },
        }
    },
}
{%- endif %}

{%- if cookiecutter.phone != "excluded" %}

# This project's own too: reauthentication/views/manage_phone.py.
FORGETS_THE_NEW_PHONE = {
    "tags": ["Account: Phone"],
    "summary": "Forget the number waiting for its code",
    "responses": {
        "200": {"$ref": "#/components/responses/PhoneNumbers"},
        "401": {"$ref": "#/components/responses/Authentication"},
    },
}
{%- endif %}

{%- if cookiecutter.invitations != "excluded" %}

# This project's own answer beside allauth's: apps/invitations/headless.py.
AWAITS_A_CODE = {
    "description": "What a link's key confirms; or, while an invited account waits for its code, whose address it is.",
    "content": {
        "application/json": {
            "schema": {
                "type": "object",
                "properties": {
                    "status": {"type": "integer"},
                    "data": {
                        "type": "object",
                        "properties": {
                            "email": {"type": "string"},
                            "invited_by": {"type": "string", "nullable": True},
                        },
                    },
                },
            }
        }
    },
}
{%- endif %}

rooted_by_allauth = schema.chroot


def chroot(spec):
{%- if cookiecutter.social_login != "excluded" %}
    spec["paths"] |= OWN_PATHS
{%- endif %}
{%- if cookiecutter.phone != "excluded" %}
    spec["paths"]["/_allauth/{client}/v1/account/phone"]["delete"] = FORGETS_THE_NEW_PHONE
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
    spec["paths"]["/_allauth/{client}/v1/auth/email/verify"]["get"]["responses"]["200"] = AWAITS_A_CODE
{%- endif %}
    rooted_by_allauth(spec)
    spec["paths"] = {VERSIONED.sub(r"/\1/", path): item for path, item in spec["paths"].items()}


schema.chroot = chroot
