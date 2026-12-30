# Phone numbers

{% if cookiecutter.phone == "required" -%}
Signing up needs a phone number, verified by a texted code. The number then signs in with the password, like the
address.
{%- else -%}
Signing up may add a phone number, verified by a texted code. It never signs anybody in.
{%- endif %} A number is never a second factor, nor a way to reset a password. People change theirs on the profile's Phone
tab: the new one is listed as unverified until its code comes back, and the old one stays until then. It is kept with
that sign-in for 15 minutes, not on the account, where it would keep its real owner from using it.

## Switching it

`{{ cookiecutter.config_prefix }}__ACCOUNTS__PHONE__ENABLED`, {{ "on" if cookiecutter.phone_enabled == "on" else "off" }} by default. Off, nobody is asked for, shown or texted
a number, and the ones saved stay.{% if cookiecutter.include_mobile %} The app's build reads `EXPO_PUBLIC_PHONE_ENABLED`.{% endif %}

Texts go through Twilio (`{{ cookiecutter.config_prefix }}__SMS__TWILIO__*`), and to the backend's log while `DEBUG` is on. The pages
that wait for a code then say it is there, on a line starting with `SMS from`:

```
docker compose logs backend | grep "SMS from"
```

## Sending a text of your own

```python
from isik.django.sms import SMSError, send_sms

try:
    send_sms(str(user.phone), _("Your order is on its way."))
except SMSError:
    ...  # the provider refused it: say so where somebody will see
```

Another provider is a sender class, named in `SMS_SENDERS` in `{{ cookiecutter.project_slug }}/{{ cookiecutter.project_slug }}/settings.py`.
In a test, `isik.django.sms.outbox` holds what was sent.

## Watch out for

- A text costs money and goes out at once, not on commit. Send it from a task, or after the commit.
- With `DEBUG` off, the backend refuses to start without the provider's credentials.
