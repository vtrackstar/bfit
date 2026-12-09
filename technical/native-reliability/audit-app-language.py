# Review-only inventory of visible HTML and likely dynamic copy. No files modified.
import json,pathlib,re
from html.parser import HTMLParser
root=pathlib.Path("language-copy-candidate")
inv=json.loads((root/"app/package-inventory.json").read_text())
pattern=re.compile(r"\b(?:fictional|rehearsal|diagnostic|quarantin\w*|native (?:record|journal|review|validation|check)|authority|training authorization|provider|transaction|revision|ledger|persistence|evidence (?:file|revision|record)|private test|originating|database pause|storage conflict)\b",re.I)
class Visible(HTMLParser):
    def __init__(self):super().__init__();self.skip=0;self.items=[]
    def handle_starttag(self,t,a):
        if t in ("style","script"):self.skip+=1
        elif not self.skip:
            for k,v in a:
                if k in ("aria-label","placeholder","title","alt") and v:self.items.append(v)
    def handle_endtag(self,t):
        if t in ("style","script") and self.skip:self.skip-=1
    def handle_data(self,t):
        if not self.skip:self.items.append(t)
def tidy(t):return " ".join(t.split())
findings=[];pages=0;scripts=0
for e in inv["entries"]:
    p=e["path"]
    if p.endswith(".html"):
        pages+=1;q=Visible();q.feed((root/p).read_text())
        for item in q.items:
            t=tidy(item)
            if pattern.search(t):findings.append((p,"static",t[:350]))
    elif p.endswith((".js",".mjs")) and (p.startswith(("app/","guides/","milestones/","shared/")) or p=="destination-record-review.mjs"):
        scripts+=1
        for line in (root/p).read_text().splitlines():
            if not re.search(r"textContent|innerText|innerHTML|setAttribute\(|\b(?:msg|status|notice|error|el|card|show|alert|confirm)\(",line):continue
            for match in re.finditer(r'(?:"([^"\n]{8,400})"|\x27([^\x27\n]{8,400})\x27)',line):
                t=tidy(match.group(1) or match.group(2))
                if pattern.search(t) and " " in t:findings.append((p,"dynamic-candidate",t[:350]))
unique=list(dict.fromkeys(findings))
print(json.dumps({"htmlPages":pages,"scriptsScanned":scripts,"flagged":len(unique),"scope":"review prompts; static text plus heuristic dynamic strings, not complete language assurance"}))
for p,kind,t in unique[:200]:print(json.dumps({"path":p,"kind":kind,"copy":t},ensure_ascii=False))
