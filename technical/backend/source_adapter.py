"""Offline normalized fixture adapter. No provider transport, PII or private source reads."""
import json
from pathlib import Path
from .contracts import Hold,validate,require
MAX_BYTES=8*1024*1024
def unique_pairs(pairs):
    result={}
    for k,v in pairs:
        require(k not in result,"duplicate_json_key")
        result[k]=v
    return result
def read_fixture(path):
    require(isinstance(path,Path) and path.is_file(),"fixture_file_required")
    try:
        with path.open("rb") as f:raw=f.read(MAX_BYTES+1)
        require(len(raw)<=MAX_BYTES,"fixture_size_limit")
        batch=json.loads(raw,object_pairs_hook=unique_pairs,parse_constant=lambda _:(_ for _ in ()).throw(Hold("nonfinite_json")))
    except (OSError,UnicodeError,json.JSONDecodeError,RecursionError):
        raise Hold("fixture_parse_error") from None
    validate(batch)
    return batch
