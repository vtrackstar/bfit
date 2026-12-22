"""Exercise the same verifier with synthetic source and corruption."""
import copy
import json
import unittest
from verify_current_guest import REQUIRED, INVENTORY, digest, verify

def encode(obj):
    return json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()

def fixture():
    files = {p: b"test" for p in REQUIRED - {"install-worker.js", "install/download-info.json"}}
    offline = [{"path": p, "bytes": len(b), "sha256": digest(b)} for p,b in sorted(files.items())]
    cohort = {"id": digest(encode(offline)), "entries": offline}
    files["install-worker.js"] = b"const COHORT=" + encode(cohort) + b";\n"
    files["install/download-info.json"] = encode({"files": len(offline), "bytes": sum(e["bytes"] for e in offline), "releaseAdmission": False})
    entries = [{"path": p, "bytes": len(b), "sha256": digest(b)} for p,b in sorted(files.items())]
    manifest = {"entries": entries, "releaseAdmission": False, "localBetaAdmission": True,
                "stats": {"files": len(entries), "bytes": sum(e["bytes"] for e in entries)}}
    raw = encode(manifest)
    files[INVENTORY] = raw
    pin = {"seal": digest(raw), "files": len(entries), "cohort": cohort["id"],
           "offlineFiles": len(offline), "offlineBytes": sum(e["bytes"] for e in offline)}
    return files, pin

class CurrentGuest(unittest.TestCase):
    def test_exact_package(self):
        files,pin = fixture()
        self.assertEqual(verify(files.__getitem__,pin),files)
    def test_bad_seal_and_asset(self):
        files,pin = fixture()
        with self.assertRaisesRegex(ValueError,"Unreviewed"):
            verify(files.__getitem__,{**pin,"seal":"0"*64})
        files["app/import.html"] = b"corrupt"
        with self.assertRaisesRegex(ValueError,"Asset mismatch"):
            verify(files.__getitem__,pin)
    def test_bad_cohort(self):
        files,pin = fixture()
        with self.assertRaisesRegex(ValueError,"Offline cohort"):
            verify(files.__getitem__,{**pin,"cohort":"0"*64})
    def test_manifest_mutates(self):
        files,pin = fixture()
        reads = 0
        def get(path):
            nonlocal reads
            if path == INVENTORY:
                reads += 1
                if reads > 1:
                    return b"changed"
            return files[path]
        with self.assertRaisesRegex(ValueError,"changed during readback"):
            verify(get,pin)
    def test_unsafe_duplicate_and_scope(self):
        for kind in ["unsafe","duplicate","scope"]:
            files,pin = fixture()
            m = json.loads(files[INVENTORY])
            if kind == "unsafe":
                m["entries"][0]["path"] = "../outside"
            elif kind == "duplicate":
                m["entries"][1]["path"] = m["entries"][0]["path"]
            else:
                m["releaseAdmission"] = True
            files[INVENTORY] = encode(m)
            with self.assertRaises(ValueError):
                verify(files.__getitem__,{**pin,"seal":digest(files[INVENTORY])})

if __name__ == "__main__":
    unittest.main()
