from allauth.socialaccount.adapter import get_adapter
from allauth.socialaccount.models import SocialApp
from django.http import Http404

from apps.users.reauthentication.forms.provider_token import APPLE


def apple_app_or_404(request):
    try:
        return get_adapter().get_app(request, APPLE)
    except SocialApp.DoesNotExist:
        raise Http404 from None
