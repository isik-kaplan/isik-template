from allauth.account.models import EmailAddress
{%- if cookiecutter.phone == "required" %}
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
{%- else %}
from django.core.management.base import BaseCommand
{%- endif %}
from django.db import transaction

from apps.users.models.user import User
from apps.users.names import NameRequirement

from {{ cookiecutter.project_slug }}.config import CONFIG as config


class Command(BaseCommand):
    help = "Creates a local-dev superuser from SETUP__SUPERUSER__* if none exists."

    def handle(self, *args, **options):
        if User.objects.filter(is_superuser=True).exists():
            self.stdout.write("A superuser already exists, skipping.")
            return
        # Only where a handle is asked for at all, so the superuser looks like everybody else.
        asks_for_a_handle = "username" in NameRequirement.current().offered
{%- if cookiecutter.phone == "required" %}
        # Only while numbers are switched on: off, nobody is asked for one.
        number = {"phone": config.SETUP.SUPERUSER.PHONE, "phone_verified": True} if settings.PHONE == "required" else {}
        if number and not number["phone"]:
            raise CommandError("SETUP__SUPERUSER__PHONE is empty, and every account needs a number.")
{%- endif %}
        with transaction.atomic():
            user = User.objects.create_superuser(
                email=config.SETUP.SUPERUSER.EMAIL,
                password=config.SETUP.SUPERUSER.PASSWORD,
                username=(config.SETUP.SUPERUSER.USERNAME or None) if asks_for_a_handle else None,
{%- if cookiecutter.phone == "required" %}
                # Verified for the same reason as the address: allauth turns away a login with no number.
                **number,
{%- endif %}
            )
            # Without a verified address allauth would hold the sign-in for a confirmation mail first.
            EmailAddress.objects.create(user=user, email=user.email, verified=True, primary=True)
        self.stdout.write(self.style.SUCCESS(f"Created superuser '{config.SETUP.SUPERUSER.EMAIL}'."))
