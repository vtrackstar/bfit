"""Read-only helper for retrieving exact files from the currently served BFit guest Worker."""
import hashlib
import urllib.request
import urllib.error
import http.client
import ssl
import time

BASE = "https://bfit-app.trainwithbfit.workers.dev/bfit/app/"

def get(path):
    assert isinstance(path, str) and path and all(part not in ("", ".", "..") for part in path.split("/"))
    assert "\\" not in path and "?" not in path and "#" not in path
    url = BASE + path
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(
                url,
                headers={
                    "User-Agent": "BFit-unified-guest-source-qualification/1.0",
                    "Cache-Control": "no-cache",
                },
            ), timeout=20) as response:
                assert response.status == 200 and response.geturl() == url
                body = response.read(8_000_001)
                assert len(body) <= 8_000_000
            return body
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError,
                http.client.RemoteDisconnected, http.client.IncompleteRead) as exc:
            reason = getattr(exc, "reason", exc)
            if isinstance(reason, ssl.SSLCertVerificationError) or attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))

def sha(body):
    return hashlib.sha256(body).hexdigest()
