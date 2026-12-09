export type Phone = 'none' | 'optional' | 'required'
{%- if cookiecutter.phone == "excluded" %}

// This project was generated without phone numbers.
export const PHONE: Phone = 'none'
{%- else %}

// EXPO_PUBLIC_PHONE_ENABLED, the backend's ACCOUNTS__PHONE__ENABLED; unset, the answer given at generation. On, the
// option chosen at generation; off, none.
const ENABLED = process.env.EXPO_PUBLIC_PHONE_ENABLED ?? '{{ "true" if cookiecutter.phone_enabled == "on" else "false" }}'
export const PHONE: Phone = ENABLED === 'true' ? '{{ cookiecutter.phone }}' : 'none'
{%- endif %}
