{% if cookiecutter.phone != "excluded" -%}
import { CONFIG } from '@/config/public'

{% endif -%}
export type Phone = 'none' | 'optional' | 'required'
{%- if cookiecutter.phone == "excluded" %}

// This project was generated without phone numbers.
export function phoneRequirement(): Phone {
  return 'none'
}
{%- else %}

// What accounts do with numbers: the option chosen at generation while the backend's ACCOUNTS__PHONE__ENABLED is
// on, none while it's off. Read when called: the config only exists at runtime, not while Next builds the pages.
export function phoneRequirement(): Phone {
  return CONFIG.ACCOUNTS.PHONE.ENABLED ? '{{ cookiecutter.phone }}' : 'none'
}
{%- endif %}
