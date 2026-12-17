"""Retry policy tests for public guest source capture; no network access."""
import importlib.util
import pathlib
import ssl
import unittest
import urllib.error
from unittest import mock

HERE = pathlib.Path(__file__).resolve().parent
SPEC = importlib.util.spec_from_file_location("guest_fetch", HERE / "fetch-current-guest-source.py")
FETCH = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(FETCH)


class GuestSourceFetchTests(unittest.TestCase):
    def response(self, body=b"verified-source"):
        response = mock.MagicMock()
        response.__enter__.return_value.status = 200
        response.__enter__.return_value.geturl.return_value = FETCH.BASE + "app/index.html"
        response.__enter__.return_value.read.return_value = body
        return response

    @mock.patch.object(FETCH.time, "sleep")
    @mock.patch.object(FETCH.urllib.request, "urlopen")
    def test_retries_transient_tls_eof_and_returns_complete_response(self, urlopen, sleep):
        urlopen.side_effect = [
            urllib.error.URLError(ssl.SSLEOFError("transient EOF")),
            self.response(),
        ]
        self.assertEqual(FETCH.get("app/index.html"), b"verified-source")
        self.assertEqual(urlopen.call_count, 2)
        sleep.assert_called_once_with(2)

    @mock.patch.object(FETCH.time, "sleep")
    @mock.patch.object(FETCH.urllib.request, "urlopen")
    def test_does_not_retry_certificate_verification_failure(self, urlopen, sleep):
        error = ssl.SSLCertVerificationError("certificate validation failed")
        urlopen.side_effect = urllib.error.URLError(error)
        with self.assertRaises(urllib.error.URLError):
            FETCH.get("app/index.html")
        urlopen.assert_called_once()
        sleep.assert_not_called()

    @mock.patch.object(FETCH.time, "sleep")
    @mock.patch.object(FETCH.urllib.request, "urlopen")
    def test_stops_after_three_transient_tls_eofs(self, urlopen, sleep):
        urlopen.side_effect = urllib.error.URLError(ssl.SSLEOFError("transient EOF"))
        with self.assertRaises(urllib.error.URLError):
            FETCH.get("app/index.html")
        self.assertEqual(urlopen.call_count, 3)
        self.assertEqual([call.args[0] for call in sleep.call_args_list], [2, 4])


if __name__ == "__main__":
    unittest.main()
