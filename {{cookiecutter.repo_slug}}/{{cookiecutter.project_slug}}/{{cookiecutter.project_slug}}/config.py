from dotenv import load_dotenv
from isik.common.config import boolean, comma_separated_list, config, integer, string

from apps.common.set_variables import SetVariables


load_dotenv(verbose=True, override=False)

CONFIG = config(
    {
        "DEBUG": boolean(),
        "SECRET_KEY": string(),
        "CREDENTIAL_KEY": string(missing_default=""),
        # What people are shown the product is called: mails, the authenticator app, the API docs.
        "NAME": string(missing_default={{ cookiecutter.project_name|tojson }}),
        "DOMAIN": string(),
        # The ports browsers use, which docker-compose.yml publishes: links keep them when they are not 80 and 443.
        "HTTP_PORT": string(missing_default="80"),
        "HTTPS_PORT": string(missing_default="443"),
        # The commit the image was built from, a build argument: many commits share a version.
        "BUILD": string(missing_default="dev"),
        "DB": {
            "NAME": string(),
            "USER": string(),
            "PASSWORD": string(),
            "HOST": string(),
            "PORT": string(),
        },
        "BROKER": {
            "USER": string(),
            "PASSWORD": string(),
            "HOST": string(),
            "PORT": string(),
        },
        "WORKER": {
            # Tasks at once, each in a process of its own; 0 is one per CPU core.
            "CONCURRENCY": integer(missing_default=2),
        },
        "CACHE": {
            # redis or database: where rate limits count.
            "BACKEND": string(missing_default={{ cookiecutter.cache|tojson }}),
            "HOST": string(missing_default=""),
            "PORT": string(missing_default="6379"),
            "PASSWORD": string(missing_default=""),
        },
        "STORAGE": {
            # disk (the media volume) or s3 (a bucket: the bundled Garage's, or a provider's).
            "BACKEND": string(missing_default={{ ("disk" if cookiecutter.storage == "disk" else "s3")|tojson }}),
            "BUCKET_NAME": string(missing_default=""),
            "ENDPOINT_URL": string(missing_default=""),
            "ACCESS_KEY_ID": string(missing_default=""),
            "SECRET_ACCESS_KEY": string(missing_default=""),
            "REGION_NAME": string(missing_default=""),
            # The provider's answer: Garage takes only "path", AWS is moving new buckets to "virtual".
            "ADDRESSING_STYLE": string(missing_default="path"),
        },
        "SETUP": {
            "SUPERUSER": {
                # Empty for no handle.
                "USERNAME": string(missing_default=""),
                "EMAIL": string(),
                "PASSWORD": string(),
{%- if cookiecutter.phone == "required" %}
                # Needed only while ACCOUNTS__PHONE__ENABLED is on; setup refuses an empty one then.
                "PHONE": string(missing_default=""),
{%- endif %}
            },
        },
        "RATE_LIMITS": {
            # Off only in e2e, which acts far faster than any person.
            "ENABLED": boolean(missing_default=True),
            # DRF rates: signed out per address, signed in per account.
            "ANONYMOUS": string(missing_default="120/minute"),
            "USER": string(missing_default="600/minute"),
        },
{%- if cookiecutter.webhooks != "excluded" %}
        "WEBHOOKS": {
            # Off serves no endpoint or delivery and sends nothing to one; the tables stay.
            "ENABLED": boolean(missing_default={{ "True" if cookiecutter.webhooks_enabled == "on" else "False" }}),
        },
{%- endif %}
{%- if cookiecutter.legal_documents not in ("none", "excluded") %}
        "LEGAL_DOCUMENTS": {
            # Off shows and asks agreement to no document; the versions written stay. The frontend reads it too.
            "ENABLED": boolean(missing_default={{ "True" if cookiecutter.legal_documents_enabled == "on" else "False" }}),
        },
{%- endif %}
{%- if cookiecutter.__attachments != "excluded" %}
        "ATTACHMENTS": {
            # Off uploads, lists and serves nothing, and keeps every file. Legal documents on need it on.
            "ENABLED": boolean(missing_default={{ "True" if cookiecutter.__attachments == "on" else "False" }}),
        },
{%- endif %}
{%- if cookiecutter.impersonation != "excluded" %}
        "IMPERSONATION": {
            # Off, staff holding users:impersonate:user may not start signing in as somebody.
            "ENABLED": boolean(missing_default={{ "True" if cookiecutter.impersonation == "on" else "False" }}),
        },
{%- endif %}
{%- if cookiecutter.invitations != "excluded" %}
        "INVITATIONS": {
            # Off, nobody is invited and no invitation or join link lets anybody sign up; the rows stay.
            "ENABLED": boolean(missing_default={{ "True" if cookiecutter.invitations == "on" else "False" }}),
        },
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" or cookiecutter.oauth_provider != "excluded" %}
        "TOKENS": {
            # What every token handed out starts with, before what sort it is: acme in acme_pat_v1_...
            "PREFIX": string(missing_default="{{ cookiecutter.project_slug.replace('_', '') }}"),
        },
{%- endif %}
{%- if cookiecutter.personal_access_tokens != "excluded" %}
        "PERSONAL_ACCESS_TOKENS": {
            # Off makes and accepts none, so a token made earlier stops working; the tables stay.
            "ENABLED": boolean(missing_default={{ "True" if cookiecutter.personal_access_tokens == "on" else "False" }}),
        },
{%- endif %}
{%- if cookiecutter.oauth_provider != "excluded" %}
        "OAUTH_PROVIDER": {
            # off, approval (a superuser approves each app), auto, or site (the admin's site settings decide).
            "MODE": string(missing_default={{ cookiecutter.oauth_provider|tojson }}),
            # RSA private key as PEM; a literal \n stands for a line break.
            "SIGNING_KEY": string(missing_default=""),
            "APPLICATIONS_PER_USER": integer(missing_default=10),
        },
{%- endif %}
{%- if cookiecutter.billing != "excluded" %}
        "BILLING": {
            # Off, the webhook isn't served and nothing is granted; subscriptions and grants already made stay.
            "ENABLED": boolean(missing_default={{ cookiecutter.billing == "on" }}),
            # Who tells of purchases: a key of settings.BILLING_BACKENDS.
            "BACKEND": string(missing_default="revenuecat"),
            # What the backend's webhook may prove itself with: more than one while one is rotated out.
            "WEBHOOK_SECRETS": comma_separated_list(missing_default=[]),
            # entitlement=feature pairs: what each of the store's entitlements grants.
            "ENTITLEMENTS": comma_separated_list(missing_default=[]),
            # product=feature pairs: what a purchase grants where the store ties its product to no entitlement.
            "PRODUCTS": comma_separated_list(missing_default=[]),
            # product=monthly|yearly pairs, for showing a subscription's period: a trial's length tells nothing.
            "PERIODS": comma_separated_list(missing_default=[]),
            # How long past the store's expiry a grant lasts, so a renewal told late cuts nobody off.
            "LEEWAY_HOURS": integer(missing_default=24),
        },
{%- endif %}
{%- if cookiecutter.social_login != "excluded" %}
        "SOCIAL_LOGIN": {
            # Off, no provider is offered or accepted, as if PROVIDERS were empty. The frontend reads it too.
            "ENABLED": boolean(missing_default={{ cookiecutter.social_login == "on" }}),
            # The frontend reads the same variable. Credentials are OAUTH__<ID>__*.
            "PROVIDERS": comma_separated_list(missing_default=[]),
            # Nobody signs in with a password but a superuser, in the admin. The frontend reads it too.
            "ONLY": boolean(missing_default={{ cookiecutter.social_login_only }}),
        },
{%- endif %}
        "APP_LINKS": {
            # The mobile app's Android signing certificates, comma-separated SHA-256 fingerprints: its passkeys are
            # accepted only from these. The website reads the same value for assetlinks.json.
            "ANDROID_CERT_SHA256": string(missing_default=""),
        },
        "MFA": {
            # Off hides two-factor and stops asking for it at sign-in; nobody's factors are deleted. The frontend
            # reads it too.
            "ENABLED": boolean(missing_default=True),
            # Who must have a second factor: off, superusers, staff, everyone, a dotted path to a rule of your own, or
            # site, which hands it, REQUIRED_FROM and PAUSE_TOKENS to the admin's site settings.
            "REQUIRED": string(missing_default={{ cookiecutter.mfa_required|tojson }}),
            # YYYY-MM-DD: before it, people REQUIRED covers are reminded; from it, they must have one. Empty: now.
            "REQUIRED_FROM": string(missing_default=""),
            # On, the tokens of somebody who must have a second factor and has none answer 403 until they set one up.
            "PAUSE_TOKENS": boolean(missing_default=False),
        },
        "ACCOUNTS": {
            # erase or anonymize: what deleting an account does once its grace period is over.
            "DELETION": string(missing_default={{ cookiecutter.account_deletion|tojson }}),
            # How long a person has to change their mind, by signing back in.
            "DELETION_AFTER_DAYS": integer(missing_default=14),
            # false, nobody deletes their own account; staff holding users:delete:user still can. site, the admin's
            # site settings decide it and the days above. The clients ask the API.
            "SELF_DELETION": string(missing_default="true"),
            # Days the mobile app stays signed in unused, renewed as it is used; 0 keeps it until they sign out. site,
            # the admin's site settings decide. A browser's session keeps Django's two weeks.
            "APP_SESSION_DAYS": string(missing_default={{ cookiecutter.app_session_days|tojson }}),
{%- if cookiecutter.profile_photo != "excluded" %}
            # Whether people may put a photo on their profile: on, off, or site.
            "PROFILE_PHOTO": string(missing_default={{ cookiecutter.profile_photo|tojson }}),
{%- endif %}
            "INACTIVE": {
                # Whether an account nobody has used for AFTER_DAYS is deleted: on, off, or site, which hands the days
                # over too. Its person is warned by mail WARNING_DAYS before, and using it calls the deletion off.
                "DELETE": string(missing_default={{ cookiecutter.delete_inactive_accounts|tojson }}),
                "AFTER_DAYS": integer(missing_default=730),
                "WARNING_DAYS": integer(missing_default=30),
            },
            # The youngest somebody may be to have an account, by the birth date they give; 0 asks nobody. Or site.
            "MINIMUM_AGE": string(missing_default={{ cookiecutter.minimum_age|tojson }}),
            # Whether the mobile app asks its store for the person's age group where the law requires it: on, off, site.
            "STORE_AGE_CHECK": string(missing_default={{ cookiecutter.store_age_check|tojson }}),
            # Countries it asks in where the store can't say itself that a law applies. A lawyer's list, not ours.
            "STORE_AGE_REGIONS": comma_separated_list(missing_default=[]),
            # Whether an address on a domain staff list as temporary makes no account: on, off, or site.
            "REFUSE_TEMPORARY_EMAILS": string(missing_default={{ cookiecutter.refuse_temporary_emails|tojson }}),
            # What a signup asks somebody to be called: one of apps/users/names.py's NameRequirement.
            "NAME_REQUIREMENT": string(missing_default={{ cookiecutter.name_requirement|tojson }}),
{%- if cookiecutter.phone != "excluded" %}
            # Off, accounts are as with no phone at all: nobody is asked for, shown or texted a number.
            "PHONE": {"ENABLED": boolean(missing_default={{ "True" if cookiecutter.phone_enabled == "on" else "False" }})},
{%- endif %}
        },
        "LANGUAGES": {
            # Empty: every language this build ships. Else the codes people may see and pick, the default among them;
            # site, the admin's site settings pick them. The catalogs stay whole either way.
            "OFFERED": string(missing_default=""),
        },
{%- if cookiecutter.data_export != "excluded" %}
        "DATA_EXPORT": {
            # Whether people may download their own data: on, off, or site, which hands the days over too.
            "ENABLED": string(missing_default={{ cookiecutter.data_export|tojson }}),
            # Days between one export and the next somebody may ask for, and days a finished one can be downloaded.
            "EVERY_DAYS": integer(missing_default=1),
            "KEEP_DAYS": integer(missing_default=7),
        },
{%- endif %}
{%- if cookiecutter.people_export != "excluded" %}
        "PEOPLE_EXPORT": {
            # Whether staff with the permission may export people as a spreadsheet: on, off or site.
            "ENABLED": string(missing_default={{ cookiecutter.people_export|tojson }}),
            # Days a file is kept unless whoever makes it picks others, and the fewest and most they may pick.
            # MOST_DAYS empty: also for good. Both the same: nobody picks.
            "KEEP_DAYS": integer(missing_default=7),
            "LEAST_DAYS": integer(missing_default=1),
            "MOST_DAYS": string(missing_default=""),
        },
{%- endif %}
{%- if cookiecutter.offline != "excluded" %}
        "OFFLINE": {
            # Whether people may keep a copy of their own data on their device: on, off, or site, with the days.
            "ENABLED": string(missing_default={{ cookiecutter.offline|tojson }}),
            # Days a device keeps its copy without coming back.
            "DAYS": integer(missing_default=30),
        },
{%- endif %}
        "SENTRY": {
            "DSN": string(missing_default=None),
            "TRACES_SAMPLE_RATE": string(missing_default="0"),
        },
        "LOGGING": {
            "FORMAT": string(missing_default="console"),
            # "non-2xx", "all" or "none".
            "REQUESTS": string(missing_default="non-2xx"),
            # A slow request is logged whatever it answered. Zero turns that off.
            "SLOW_REQUEST_MS": integer(missing_default=1000),
        },
        "EMAIL": {
            # Only e2e sets it, forcing the provider despite DEBUG.
            "BACKEND": string(missing_default=""),
{%- if cookiecutter.email == "smtp" %}
            "SMTP": {
                "HOST": string(),
                "PORT": string(),
                # Blank for a server that asks for neither.
                "USER": string(missing_default=""),
                "PASSWORD": string(missing_default=""),
                "USE_TLS": boolean(missing_default=True),
            },
{%- endif %}
            "DEFAULT_FROM": string(),
            # Emails refused without a clear reason before our notices skip the address; or site.
            "UNCLEAR_BOUNCES": string(missing_default="site"),
            # Who reports mail that came back later: an adapter isik has, or the path of the project's own.
            "BOUNCE_ADAPTER": string(missing_default="stalwart"),
            "BOUNCE_WEBHOOK_KEY": string(missing_default=""),
        },
{%- if cookiecutter.phone != "excluded" %}
        "SMS": {
            # Only e2e sets it, forcing the file sender despite DEBUG.
            "BACKEND": string(missing_default=""),
            # Where the file sender appends; the mobile flows' native backend can't make /sms on macOS.
            "FILE_PATH": string(missing_default="/sms/messages.jsonl"),
{%- if cookiecutter.sms == "twilio" %}
            # Empty in development, where texts go to the log; isik.E024 refuses a production start without them.
            "TWILIO": {
                "ACCOUNT_SID": string(missing_default=""),
                "AUTH_TOKEN": string(missing_default=""),
                "FROM": string(missing_default=""),
            },
{%- endif %}
        },
{%- endif %}
        # Push is off until a service has credentials: see .env.example.
        "PUSH": {
            "APNS": {
                "TEAM_ID": string(missing_default=""),
                "KEY_ID": string(missing_default=""),
                "KEY": string(missing_default=""),
                "KEYS": {
                    environment: {"KEY_ID": string(missing_default=""), "KEY": string(missing_default="")}
                    for environment in ("SANDBOX", "PRODUCTION")
                },
                "TOPIC": string(missing_default={{ cookiecutter.app_id|tojson }}),
            },
            "FCM": {
                "CREDENTIALS": string(missing_default=""),
            },
            "WEB": {
                "VAPID_KEY": string(missing_default=""),
                "SUBJECT": string(missing_default={{ ("https://" ~ cookiecutter.domain) | tojson }}),
            },
        },
    },
    prefix="{{ cookiecutter.config_prefix }}",
    environ=SetVariables(),
)
