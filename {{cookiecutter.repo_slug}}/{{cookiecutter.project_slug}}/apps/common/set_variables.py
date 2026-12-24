import os


class SetVariables:
    """The environment less what is set to nothing, for config.py: a hosting panel passes every variable compose names,
    those left blank included, and a blank one means its default, not a value."""

    def __contains__(self, name):
        return os.environ.get(name, "") != ""

    def __getitem__(self, name):
        return os.environ[name]
