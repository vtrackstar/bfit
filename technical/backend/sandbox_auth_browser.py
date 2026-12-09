"""Loopback-only owner browser for the existing single-account Auth smoke.
Not a deployed app route; no account enrollment, training data or persistence.
Run from repository root: python -m technical.backend.sandbox_auth_browser
"""
import html
import secrets
import re
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs
import httpx
from .sandbox_auth_smoke import smoke, valid_key

REF = "plymigufepnnlzgybpuh"
HOST = "127.0.0.1:8765"
ORIGIN = "http://" + HOST
FIELDS = {"csrf", "key", "email", "password", "confirm"}
CHECKS = ("unauthenticatedRejected", "passwordSignIn", "verifiedUser", "localLogout", "refreshRejectedAfterLogout")

def page(csrf, result=None):
    if result is None:
        body = """<p>Use only the dedicated BFit sandbox test account. This test signs in, verifies your account, signs out and checks that the old refresh credential is rejected. It does not upload workouts.</p>
<form method="post" action="/test" autocomplete="off">
<input type="hidden" name="csrf" value="%s">
<label>Sandbox publishable key<input name="key" type="password" required maxlength="220" autocomplete="off"></label>
<label>Test email<input name="email" type="email" required maxlength="254" autocomplete="off"></label>
<label>Test password<input name="password" type="password" required maxlength="1024" autocomplete="off"></label>
<label><input type="checkbox" name="confirm" value="yes" required> I am using the dedicated sandbox test account.</label>
<button>Run sign-in and sign-out test</button></form>""" % html.escape(csrf)
    else:
        names = ("Unauthenticated request rejected", "Password sign-in", "Verified account", "Local sign-out", "Old refresh credential rejected")
        body = "<h2>Test results</h2><ul>" + "".join("<li>%s: %s</li>" % (name, "Passed" if result.get(k) is True else "Not verified") for k,name in zip(CHECKS,names)) + "</ul>"
        body += "<p>Training synchronization and public account activation remain disabled.</p>"
        if not all(result.get(k) is True for k in CHECKS):
            body += "<p>Check sandbox sessions in the provider dashboard before retrying. A failed connection may leave session status uncertain.</p>"
        body += '<p><a href="/">Return to test screen</a></p>'
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BFit | Account test</title><style>body{font:1rem system-ui,sans-serif;max-width:32rem;margin:2rem auto;padding:0 1rem;line-height:1.55}label{display:block;margin:1rem 0}input:not([type=checkbox]){display:block;width:100%;box-sizing:border-box;padding:.8rem;font:inherit}button{font:inherit;padding:.85rem;width:100%}a:focus-visible,input:focus-visible,button:focus-visible{outline:3px solid #a34b90}</style><main><h1>BFit account test</h1><p>Private local test · not the public app</p>'+body+'</main></html>').encode()

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args): pass
    def send_page(self,status,data):
        self.send_response(status)
        for k,v in {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Length":str(len(data))}.items(): self.send_header(k,v)
        self.end_headers();self.wfile.write(data)
    def valid_host(self):
        return self.headers.get_all("Host")==[HOST]
    def do_GET(self):
        if not self.valid_host() or self.path!="/":
            self.send_page(403,b"Request denied");return
        self.send_page(200,page(self.server.csrf))
    def do_POST(self):
        try:
            if not self.valid_host() or self.path!="/test" or self.headers.get_all("Origin")!=[ORIGIN] or self.headers.get_all("Content-Type")!=["application/x-www-form-urlencoded"] or self.headers.get("Transfer-Encoding") is not None: raise ValueError()
            lengths=self.headers.get_all("Content-Length")
            if not lengths or len(lengths)!=1 or not re.fullmatch(r"[0-9]{1,5}",lengths[0]) or not 0<int(lengths[0])<=16384:raise ValueError()
            form=parse_qs(self.rfile.read(int(lengths[0])).decode("utf-8"),strict_parsing=True,keep_blank_values=True,max_num_fields=5)
            if set(form)!=FIELDS or any(len(v)!=1 for v in form.values()):raise ValueError()
            data={k:v[0] for k,v in form.items()}
            if not secrets.compare_digest(data["csrf"],self.server.csrf) or data["confirm"]!="yes" or not valid_key(data["key"]):raise ValueError()
            if not 3<=len(data["email"])<=254 or "@" not in data["email"] or not 1<=len(data["password"])<=1024:raise ValueError()
        except (ValueError,UnicodeError,TypeError):
            self.send_page(400,b"Request denied. Return to the local test screen.");return
        self.server.csrf=secrets.token_urlsafe(32)
        try:
            with httpx.Client(timeout=10.0,follow_redirects=False,trust_env=False) as client:
                result=smoke(client,REF,data["key"],data["email"],data["password"],confirmed=True)
        except Exception:
            result={}
        self.send_page(200,page(self.server.csrf,result))

def main():
    with HTTPServer(("127.0.0.1",8765),Handler) as server:
        server.csrf=secrets.token_urlsafe(32)
        print("Open "+ORIGIN+" in your browser. Press Ctrl+C to stop.")
        try:server.serve_forever()
        except KeyboardInterrupt:pass

if __name__=="__main__":main()
