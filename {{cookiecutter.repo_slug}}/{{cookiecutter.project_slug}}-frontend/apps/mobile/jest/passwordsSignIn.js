{% if cookiecutter.social_login != "excluded" -%}
// Whatever EXPO_PUBLIC_SOCIAL_LOGIN_ONLY and _ENABLED the build holds; a test of either sets it itself.
process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ONLY = 'false'
process.env.EXPO_PUBLIC_SOCIAL_LOGIN_ENABLED = 'true'
{% endif -%}
{% if cookiecutter.legal_documents != "excluded" -%}
// Whatever EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED the build holds; a test of them off sets it itself.
process.env.EXPO_PUBLIC_LEGAL_DOCUMENTS_ENABLED = 'true'
{% endif -%}
