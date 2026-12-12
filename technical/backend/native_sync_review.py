"""Isolated server-owned native review bridge. Requires assembled pinned sources and a private ESM package boundary."""
import json,subprocess,os
from pathlib import Path
def review_native_candidate(binding,prior,candidate):
    root=Path(__file__).resolve().parents[2]
    try:
        p=subprocess.run(["node",str(root/"technical/native-reliability/server-native-sync-review.mjs")],cwd=root,input=json.dumps(dict(binding=binding,prior=prior,candidate=candidate),ensure_ascii=True),text=True,capture_output=True,timeout=15,check=True,env={**os.environ,"TZ":"America/New_York"})
        result=json.loads(p.stdout)
        return result if isinstance(result,dict) else None
    except (OSError,ValueError,subprocess.SubprocessError):return None
