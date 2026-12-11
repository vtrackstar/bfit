"""Compatibility import for the reviewed journey; one source of truth."""
import importlib.util,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location("_bfit_bounded_journey",Path(__file__).with_name("bounded-qa-journey.py"))
m=importlib.util.module_from_spec(spec);sys.modules[spec.name]=m;spec.loader.exec_module(m)
from _bfit_bounded_journey import *
