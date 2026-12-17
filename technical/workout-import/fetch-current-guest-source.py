"""Read-only, integrity-checked retrieval of the current public BFit guest package."""
import hashlib
import http.client
import ssl
import time
import urllib.error
import urllib.request

BASE = "https://bfit-app.trainwithbfit.workers.dev/bfit/app/"

def get(path):
    assert isinstance(path, str) and len(path) <= 250
    assert all(part and part not in (".", "..") for part in path.split("/"))
    assert "\\" not in path and "?" not in path and "#" not in path
    url = BASE + path
    for attempt in range(3):
        try:
            with urllib.request.urlopen(
                urllib.request.Request(
                    url,
                    headers={
                        "User-Agent": "BFit-current-guest-source-readback/1.0",
                        "Cache-Control": "no-cache",
                    },
                ),
                timeout=20,
            ) as response:
                assert response.status == 200 and response.geturl() == url
                body = response.read(8_000_001)
                assert len(body) <= 8_000_000
                return body
        except urllib.error.HTTPError:
            raise
        except (
            urllib.error.URLError,
            TimeoutError,
            ConnectionError,
            http.client.RemoteDisconnected,
            http.client.IncompleteRead,
        ) as exc:
            reason = exc.reason if isinstance(exc, urllib.error.URLError) else exc
            if isinstance(reason, ssl.SSLCertVerificationError):
                raise
            retryable = isinstance(
                reason,
                (
                    TimeoutError,
                    ConnectionError,
                    http.client.RemoteDisconnected,
                    http.client.IncompleteRead,
                    ssl.SSLEOFError,
                ),
            )
            if not retryable or attempt == 2:
                raise
            time.sleep(2 * (attempt + 1))

def sha256(body):
    return hashlib.sha256(body).hexdigest()
