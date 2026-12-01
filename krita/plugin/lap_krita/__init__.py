"""Krita entry point. Core modules remain importable outside Krita for tests."""
try:
    from krita import Krita
except ImportError:
    pass
else:
    from .extension import LapExtension
    extension = LapExtension(Krita.instance())
    Krita.instance().addExtension(extension)
