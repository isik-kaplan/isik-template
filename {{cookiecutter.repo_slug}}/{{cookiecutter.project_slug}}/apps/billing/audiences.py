from isik.django.apps.notifications.audiences import Field


class StillOnTrial(Field):
    """The user, while their trial is still about to renew: asked as the notice goes out, which may be a while after
    it was raised."""

    def recipients(self, notice):
        # Here, since the kinds are declared while the models are still loading.
        from apps.billing.trials import turning

        still = turning().filter(reference=notice.snapshot["subscription"])
        return super().recipients(notice).filter(pk__in=still.values("holder"))
