"""pytest plugin, imported before Django builds its settings: the suite runs with webhooks switched on whatever .env
says, since the notice kinds take their channels from the switch once, at import. A test of them off asks for
`webhooks_off`."""

import os


os.environ["{{ cookiecutter.config_prefix }}__WEBHOOKS__ENABLED"] = "true"
