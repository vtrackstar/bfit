import http.client
import threading
import unittest
from unittest.mock import patch
from urllib.parse import urlencode
from http.server import HTTPServer
from . import sandbox_auth_browser as browser

class BrowserSmokeTests(unittest.TestCase):
    def setUp(self):
        self.server=HTTPServer(("127.0.0.1",0),browser.Handler)
        self.server.csrf="test-only-csrf"
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True)
        self.thread.start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.thread.join,3)
        self.addCleanup(self.server.shutdown)
    def request(self,method,path,body=None,headers=None):
        conn=http.client.HTTPConnection("127.0.0.1",self.server.server_port,timeout=3)
        try:
            conn.request(method,path,body=body,headers=headers or {"Host":browser.HOST})
            r=conn.getresponse()
            return r.status,dict(r.getheaders()),r.read().decode()
        finally:conn.close()
    def submit(self,**overrides):
        fields=dict(csrf=self.server.csrf,key="sb_publishable_fixture123456789",email="fixture@example.invalid",password="fixture-only",confirm="yes")
        fields.update(overrides)
        return self.request("POST","/test",urlencode(fields),{"Host":browser.HOST,"Origin":browser.ORIGIN,"Content-Type":"application/x-www-form-urlencoded"})
    def test_form_and_headers(self):
        status,h,body=self.request("GET","/")
        self.assertEqual(status,200)
        self.assertEqual(h["Cache-Control"],"no-store")
        self.assertIn("frame-ancestors 'none'",h["Content-Security-Policy"])
        self.assertIn('type="password"',body)
        self.assertIn('name="csrf"',body)
    def test_reject_wrong_host(self):
        self.assertEqual(self.request("GET","/",headers={"Host":"other.invalid"})[0],403)
    def test_reject_cross_origin(self):
        with patch.object(browser,"smoke") as run:
            self.assertEqual(self.request("POST","/test","x=y",{"Host":browser.HOST,"Origin":"https://other.invalid","Content-Type":"application/x-www-form-urlencoded"})[0],400)
            run.assert_not_called()
    def test_reject_bad_csrf_and_secret_key(self):
        with patch.object(browser,"smoke") as run:
            self.assertEqual(self.submit(csrf="wrong")[0],400)
            self.assertEqual(self.submit(key="sb_secret_fixture123456")[0],400)
            self.assertEqual(self.submit(confirm="no")[0],400)
            run.assert_not_called()
    def test_success_results_and_replay_refusal(self):
        old=self.server.csrf
        with patch.object(browser,"smoke",return_value={k:True for k in browser.CHECKS}) as run:
            status,headers,body=self.submit()
            self.assertEqual(status,200)
            self.assertEqual(body.count(": Passed"),5)
            self.assertNotIn("fixture-only",body)
            self.assertNotIn("fixture@example.invalid",body)
            self.assertNotIn("sb_publishable_fixture",body)
            self.assertNotEqual(old,self.server.csrf)
            self.assertEqual(self.submit(csrf=old)[0],400)
            self.assertEqual(run.call_count,1)
            self.assertEqual(run.call_args.args[1],browser.REF)
            self.assertTrue(run.call_args.kwargs["confirmed"])
    def test_error_does_not_leak(self):
        with patch.object(browser,"smoke",side_effect=RuntimeError("private fixture detail")):
            status,_,body=self.submit()
            self.assertEqual(status,200)
            self.assertNotIn("private fixture detail",body)
            self.assertEqual(body.count(": Not verified"),5)
            self.assertIn("before retrying",body)
    def test_reject_unknown_route(self):
        self.assertEqual(self.request("GET","/unknown")[0],403)

if __name__=="__main__":unittest.main()
