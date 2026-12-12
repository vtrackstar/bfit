"""Serve the single source account preview as CSP-compatible isolated assets."""
from pathlib import Path
import re
ROOT=Path(__file__).resolve().parents[1]/"app-integration"
def account_asset(name):
    if name in ("account-sync-transport.fixture.mjs","training-sync-contract.mjs"):
        return (ROOT/name).read_text()
    raw=(ROOT/"connected-account-preview.html.txt").read_text()
    styles=re.findall(r"<style>([\s\S]*?)</style>",raw)
    scripts=re.findall(r'<script type="module">([\s\S]*?)</script>',raw)
    if len(styles)!=1 or len(scripts)!=1:raise RuntimeError("Account asset structure changed")
    if name=="account.css":return styles[0]
    if name=="account.mjs":return scripts[0]
    if name=="index.html":return raw.replace("<style>"+styles[0]+"</style>",'<link rel="stylesheet" href="account.css">').replace('<script type="module">'+scripts[0]+"</script>",'<script type="module" src="account.mjs"></script>')
    raise ValueError("Unknown account asset")
