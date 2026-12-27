from allauth.headless.account.inputs import AddEmailInput as _AddEmailInput

from apps.users.temporary_emails import TEMPORARY_EMAIL, is_refused


class AddEmailInput(_AddEmailInput):
    def clean_email(self):
        if is_refused(self.cleaned_data["email"]):
            raise TEMPORARY_EMAIL
        return super().clean_email()
