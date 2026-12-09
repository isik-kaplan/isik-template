"""The server-side re-authentication gate: anybody holding a session can skip a frontend prompt."""

from allauth.headless.base.response import {% if cookiecutter.impersonation != "excluded" %}APIResponse, {% endif %}ReauthenticationResponse

from apps.common.logging import REAUTHENTICATION_DEMANDED, log
{%- if cookiecutter.impersonation != "excluded" %}
from apps.users.impersonation import REFUSED_CODE, REFUSED_MESSAGE, impersonator_pk
{%- endif %}
from apps.users.reauthentication.proof import has_proven_who_they_are, spend_the_proof


# A status code alone can't tell "prove it is you" from "not allowed".
REAUTHENTICATION_REQUIRED_HEADER = "X-Reauthentication-Required"


class ProvesWhoTheyAre:
    """Runs after allauth validates input, so a request refused anyway costs no proof round trip."""

    reauthentication_methods = frozenset()

    # Set at the gate, since the act itself may change what `is_an_act()` answers afterwards.
    spends_a_proof = False
    demanded = False

    def is_an_act(self):
        return self.request.method in self.reauthentication_methods

    def act_of(self, request):
        return f"{type(self).__name__}.{request.method}"

    def refuse_unproven(self):
        """None, or the refusal."""
{%- if cookiecutter.impersonation != "excluded" %}
        # Every change these views make, act or not: support may not change somebody's password, addresses or
        # second factors, even where the person themselves would be asked for nothing more.
        if impersonator_pk(self.request) is not None:
            return APIResponse(
                self.request, status=403, errors=[{"code": REFUSED_CODE, "message": str(REFUSED_MESSAGE)}]
            )
{%- endif %}
        if not self.is_an_act():
            return None
        if not has_proven_who_they_are(self.request):
            # Not in `refusal()`, which views override.
            self.demand_a_proof()
            return self.refusal()
        self.spends_a_proof = True
        return None

    def demand_a_proof(self):
        self.demanded = True
        log(REAUTHENTICATION_DEMANDED, user=str(self.request.user.pk), act=self.act_of(self.request))

    def refusal(self):
        """allauth's 401 listing the ways to re-authenticate; `dispatch` adds the header."""
        return ReauthenticationResponse(self.request)

    def handle_input(self, data):
        invalid = super().handle_input(data)
        return invalid if invalid is not None else self.refuse_unproven()

    def dispatch(self, request, *args, **kwargs):
        response = super().dispatch(request, *args, **kwargs)
        # This gate's refusal, or allauth's own check, which can refuse before the input reaches it.
        if isinstance(response, ReauthenticationResponse):
            response[REAUTHENTICATION_REQUIRED_HEADER] = "1"
            if not self.demanded:
                self.demand_a_proof()
        self.spend_the_proof_on_success(request, response)
        return response

    def spend_the_proof_on_success(self, request, response):
        # A refused act doesn't cost the proof.
        if self.spends_a_proof and response.status_code < 400:
            spend_the_proof(request, self.act_of(request))
