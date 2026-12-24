"""isik's two ways of deleting an account, each telling the person first, while their address is still there."""

from isik.django.apps.accounts.backends import Anonymize, Erase

from apps.users.account_deleted_mail import tell_deleted


class EraseAndTell(Erase):
    def delete(self, user):
        tell_deleted(user)
        super().delete(user)


class AnonymizeAndTell(Anonymize):
    def delete(self, user):
        tell_deleted(user)
        super().delete(user)
