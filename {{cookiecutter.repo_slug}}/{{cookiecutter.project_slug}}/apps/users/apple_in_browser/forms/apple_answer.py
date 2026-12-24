from allauth.headless.internal.restkit import inputs


class AppleAnswerInput(inputs.Input):
    secret = inputs.CharField()
    code = inputs.CharField()
