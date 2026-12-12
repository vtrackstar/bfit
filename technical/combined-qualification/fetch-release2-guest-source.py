"""Read-only retrieval of exact already-qualified public guest package for private CI.
No deployment, secrets, user records or provider mutation. Reject changed sources.
"""
import concurrent.futures,hashlib,json,pathlib,urllib.request,urllib.error,http.client,time,ssl
BASE="https://bfit-app.trainwithbfit.workers.dev/bfit/app/"
SEAL="b2a083d0b52b1794d534d1e40021d163b26bf464d6e8736e0f13c435d20fa564"
root=pathlib.Path("combined-guest-release2-source")
def get(p):
    assert isinstance(p,str) and all(x and x not in (".","..") for x in p.split("/")) and "\\" not in p and "?" not in p and "#" not in p
    url=BASE+p
    # Retry transient transport failures only. HTTP errors, redirects,
    # integrity mismatches, certificate errors and oversized bodies fail closed.
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":"BFit-combined-source-reconciliation/1.0","Cache-Control":"no-cache"}),timeout=20) as r:
                assert r.status==200 and r.geturl()==url
                b=r.read(8_000_001);assert len(b)<=8_000_000
            return b
        except urllib.error.HTTPError:
            raise
        except (urllib.error.URLError,TimeoutError,ConnectionError,http.client.RemoteDisconnected,http.client.IncompleteRead) as exc:
            reason=getattr(exc,"reason",exc)
            if isinstance(reason,ssl.SSLCertVerificationError) or not isinstance(reason,(TimeoutError,ConnectionError,http.client.RemoteDisconnected,http.client.IncompleteRead)) or attempt==2:
                raise
            time.sleep(2*(attempt+1))
def sha(b):return hashlib.sha256(b).hexdigest()
def write(p,b):
    f=root/p;f.parent.mkdir(parents=True,exist_ok=True)
    with f.open("xb") as dest:dest.write(b)
def run(seal=SEAL, count=95):
    assert not root.exists()
    manifest="app/package-inventory.json"
    raw=get(manifest);assert sha(raw)==seal,"Public guest package changed; review new source before proceeding"
    entries=json.loads(raw)["entries"]
    assert len(entries)==count and len({e["path"] for e in entries})==count
    assert manifest not in {e["path"] for e in entries}
    write(manifest,raw)
    def check(e):
        p=e["path"];b=get(p);assert len(b)==e["bytes"] and sha(b)==e["sha256"],p;write(p,b)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(check,entries))
    print("Exact public guest source verified",seal,len(entries))
if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output",choices=("combined-guest-release2-source","account-release2-source"),default="combined-guest-release2-source")
    parser.add_argument("--current-local-beta", action="store_true", help="Pin the verified Dec 11 local training/nutrition release")
    args=parser.parse_args()
    root=pathlib.Path(args.output)
    run("c5d1194d4646b99fb7f651a41279e7bb481eacd30ca6d59e38d2c0dd4cfb2619",173) if args.current_local_beta else run()
