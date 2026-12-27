# autodiscover_tasks() doesn't recurse: import each task submodule here.
from apps.users.tasks.account_mail import send_account_mail
from apps.users.tasks.email_domain_lists import refresh_email_domain_list, refresh_email_domain_lists
from apps.users.tasks.health_check import ping
from apps.users.tasks.inactive_accounts import (
    delete_inactive_account,
    sweep_inactive_accounts,
    warn_inactive_account,
)
from apps.users.tasks.logins_closed import tell_the_people_a_rung_signed_out
from apps.users.tasks.second_factor_reminders import remind_of_second_factor
from apps.users.tasks.unverified import remove_unverified_accounts


__all__ = [
    "delete_inactive_account",
    "ping",
    "refresh_email_domain_list",
    "refresh_email_domain_lists",
    "remind_of_second_factor",
    "remove_unverified_accounts",
    "send_account_mail",
    "sweep_inactive_accounts",
    "tell_the_people_a_rung_signed_out",
    "warn_inactive_account",
]
