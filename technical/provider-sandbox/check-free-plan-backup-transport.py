"""Fictional backup transport rehearsal only; not hosted restore admission."""
import hashlib,json,os,re,shutil,subprocess,tempfile
from pathlib import Path
assert os.environ.get("CI")=="true" and os.environ.get("GITHUB_ACTIONS")=="true"
container=os.environ["BFIT_BACKUP_FIXTURE_CONTAINER"]
assert re.fullmatch(r"[a-f0-9]{64}",container)
SOURCE="bfit_backup_source"
OLD="bfit_backup_restore_old"
NEW="bfit_backup_restore_new"
def run(args,data=None):
    r=subprocess.run(args,input=data,capture_output=True,check=False,timeout=60)
    if r.returncode:raise RuntimeError("fictional backup command failed: "+args[0]+" "+str(r.returncode))
    return r.stdout
def docker(*args,data=None):
    return run(["docker","exec","-i",container,*args],data)
def query(db,sql):
    assert db in (SOURCE,OLD,NEW)
    return docker("psql","-X","-qAt","-v","ON_ERROR_STOP=1","-U","bfit_fixture","-d",db,data=sql.encode()).decode().strip()
assert query(SOURCE,"SELECT current_database()||':'||current_user||':'||(current_setting('server_version_num')::int/10000)::text;")=="bfit_backup_source:bfit_fixture:17"
assert query(SOURCE,"SELECT count(*) FROM pg_namespace WHERE nspname IN ('bfit_account','bfit_training_candidate');")=="0"
# Minimal fictional transport fixture, deliberately not the application schema.
query(SOURCE,"""
CREATE SCHEMA bfit_account;
CREATE SCHEMA bfit_training_candidate;
CREATE TABLE bfit_account.identity(account_id uuid PRIMARY KEY,lifecycle text NOT NULL,revision bigint NOT NULL);
CREATE TABLE bfit_training_candidate.consent(account_id uuid PRIMARY KEY REFERENCES bfit_account.identity,enabled boolean NOT NULL,revision bigint NOT NULL,epoch bigint NOT NULL);
CREATE TABLE bfit_training_candidate.customer_journal(account_id uuid REFERENCES bfit_account.identity,version bigint NOT NULL,body jsonb NOT NULL,PRIMARY KEY(account_id,version));
INSERT INTO bfit_account.identity VALUES ('00000000-0000-4000-8000-000000000001','active',1),('00000000-0000-4000-8000-000000000002','active',1);
INSERT INTO bfit_training_candidate.consent SELECT account_id,true,1,1 FROM bfit_account.identity;
INSERT INTO bfit_training_candidate.customer_journal SELECT account_id,1,jsonb_build_object('fictional',true,'effort',5) FROM bfit_account.identity;
""")
def snapshot(db):
    return json.loads(query(db,"""SELECT jsonb_build_object('identity',(SELECT jsonb_agg(to_jsonb(i) ORDER BY account_id) FROM bfit_account.identity i),'consent',(SELECT jsonb_agg(to_jsonb(c) ORDER BY account_id) FROM bfit_training_candidate.consent c),'journal',(SELECT jsonb_agg(to_jsonb(j) ORDER BY account_id,version) FROM bfit_training_candidate.customer_journal j))::text;"""))
def dump():
    return docker("pg_dump","-Fc","-U","bfit_fixture","-d",SOURCE)
def sha(data):return hashlib.sha256(data).hexdigest()
before=snapshot(SOURCE);old_dump=dump()
query(SOURCE,"""BEGIN;
UPDATE bfit_account.identity SET lifecycle='deletion-review',revision=2 WHERE account_id='00000000-0000-4000-8000-000000000001';
UPDATE bfit_training_candidate.consent SET enabled=false,revision=2,epoch=2 WHERE account_id='00000000-0000-4000-8000-000000000001';
DELETE FROM bfit_training_candidate.customer_journal WHERE account_id='00000000-0000-4000-8000-000000000001';
COMMIT;""")
after=snapshot(SOURCE);new_dump=dump()
assert len(before["journal"])==2 and len(after["journal"])==1
assert after["journal"][0]==before["journal"][1]
assert sha(old_dump)!=sha(new_dump)
with tempfile.TemporaryDirectory(prefix="bfit-fictional-backup-") as t:
    root=Path(t)
    if os.environ.get("BFIT_BACKUP_RECOVERY_MODE")=="symmetric":
        # Ephemeral generated secrets and folders ONLY in this disposable CI test.
        # In real owner use, passphrase and encrypted archive need separate custody.
        import secrets
        offsite=root/"fictional-second-location";offsite.mkdir(mode=0o700)
        keyring=root/"encryption-home";keyring.mkdir(mode=0o700)
        ledger_store=root/"fictional-independent-ledger-location";ledger_store.mkdir(mode=0o700)
        secrets_by_kind={"archive":secrets.token_urlsafe(32),"ledger":secrets.token_urlsafe(32)}
        assert secrets_by_kind["archive"]!=secrets_by_kind["ledger"]
        def gpg_run(home,secret,args):
            # The passphrase is read from stdin, never a process argument or log.
            return run(["gpg","--homedir",str(home),"--batch","--yes","--pinentry-mode","loopback","--no-symkey-cache","--passphrase-fd","0",*args],(secret+"\n").encode())
        def seal(name,raw):
            kind="ledger" if name=="independent-current-ledger" else "archive"
            destination=ledger_store if kind=="ledger" else offsite
            with tempfile.TemporaryDirectory(dir=root,prefix="plain-fixture-") as d:
                p=Path(d)/"fictional-plaintext";p.write_bytes(raw)
                dest=root/(name+".gpg")
                gpg_run(keyring,secrets_by_kind[kind],["--cipher-algo","AES256","--symmetric","--output",str(dest),str(p)])
            duplicate=destination/dest.name
            shutil.copyfile(dest,duplicate)
            encrypted=duplicate.read_bytes()
            assert encrypted==dest.read_bytes() and encrypted!=raw
            return duplicate,sha(encrypted),kind
        def recover(entry,override=None):
            path,digest,kind=entry
            encrypted=path.read_bytes()
            assert sha(encrypted)==digest
            with tempfile.TemporaryDirectory(dir=root,prefix="fresh-gnupg-") as d:
                home=Path(d);home.chmod(0o700)
                # Never import a key, reuse the encryption home, or trust cached credentials.
                assert not list(home.iterdir())
                try:
                    return gpg_run(home,override if override is not None else secrets_by_kind[kind],["--decrypt",str(path)])
                finally:
                    subprocess.run(["gpgconf","--homedir",str(home),"--kill","all"],capture_output=True,timeout=15)
        def deny(entry,secret=None):
            try:recover(entry,secret)
            except (AssertionError,RuntimeError):pass
            else:raise AssertionError("invalid recovery accepted")
    else:
        root=Path(t);keyring=root/"gnupg";keyring.mkdir(mode=0o700)
        offsite=root/"fictional-second-location";offsite.mkdir(mode=0o700)
        g=["gpg","--homedir",str(keyring),"--batch","--yes"]
        # Empty passphrase is solely for this ephemeral CI-only key.
        run(g+["--pinentry-mode","loopback","--passphrase","","--quick-generate-key","BFit Fictional Backup <backup-fixture@example.invalid>","default","default","1d"])
        keyrows=run(g+["--with-colons","--list-keys","backup-fixture@example.invalid"]).decode().splitlines()
        fingerprint=next(row.split(":")[9] for row in keyrows if row.startswith("fpr:"))
        assert re.fullmatch(r"[A-F0-9]{40,64}",fingerprint)
        def seal(name,raw):
            dest=root/(name+".gpg")
            run(g+["--trust-model","always","--recipient",fingerprint,"--output",str(dest),"--encrypt"],raw)
            duplicate=offsite/dest.name
            shutil.copyfile(dest,duplicate)
            encrypted=duplicate.read_bytes()
            assert encrypted==dest.read_bytes() and encrypted!=raw
            return duplicate,sha(encrypted)
        def recover(entry):
            path,digest=entry
            encrypted=path.read_bytes()
            assert sha(encrypted)==digest
            return run(g+["--pinentry-mode","loopback","--passphrase","","--decrypt"],encrypted)
    stale=seal("old",old_dump);current=seal("current",new_dump)
    # Independently generated latest fence, not extracted from the old backup.
    # Separate folder models custody only; no real offsite independence claimed.
    ledger=json.dumps({"generation":2,"fence":after["identity"][0],"consent":after["consent"][0]},sort_keys=True).encode()
    external=seal("independent-current-ledger",ledger)
    assert recover(external)==ledger
    bad=root/"damaged.gpg";raw=stale[0].read_bytes();bad.write_bytes(raw[:-1]+bytes([raw[-1]^1]))
    if os.environ.get("BFIT_BACKUP_RECOVERY_MODE")=="symmetric":
        deny((bad,stale[1],"archive"))
        # An attacker can recompute a plain digest; encryption integrity must still deny.
        deny((bad,sha(bad.read_bytes()),"archive"))
        deny(current,secrets_by_kind["ledger"])
        deny(external,secrets_by_kind["archive"])
        deny(current,"fictional-wrong-passphrase")
        subprocess.run(["gpgconf","--homedir",str(keyring),"--kill","all"],capture_output=True,timeout=15)
        shutil.rmtree(keyring)
        # A fresh environment can recover both without the original keyring.
        assert recover(current)==new_dump and recover(external)==ledger
        print("BFIT_KEYRING_INDEPENDENT_RECOVERY_PASS; fresh empty GPG homes; original encryption home removed; wrong passphrase and tamper denied; distinct ledger secret; fictional only")
    else:
        try:recover((bad,stale[1]))
        except AssertionError:pass
        else:raise AssertionError("tampered encrypted archive accepted")
    for target,entry,original in ((OLD,stale,old_dump),(NEW,current,new_dump)):
        docker("createdb","-U","bfit_fixture",target)
        recovered=recover(entry);assert sha(recovered)==sha(original)
        docker("pg_restore","--exit-on-error","--single-transaction","-U","bfit_fixture","-d",target,data=recovered)
    assert snapshot(OLD)==before and snapshot(NEW)==after
    # Demonstrate why the independently current fence is needed. The
    # historical dump really restores previously deleted fictional rows.
    expected=json.loads(recover(external))
    assert snapshot(OLD)["identity"][0]!=expected["fence"]
    assert snapshot(OLD)["consent"][0]!=expected["consent"]
    assert snapshot(NEW)["identity"][0]==expected["fence"]
    assert snapshot(NEW)["consent"][0]==expected["consent"]
    assert all(j["account_id"]!=expected["fence"]["account_id"] for j in snapshot(NEW)["journal"])
print("BFIT_FREE_PLAN_ENCRYPTED_BACKUP_TRANSPORT_PASS; actual PG17 dump, encrypted second copy, decrypt, two isolated restores, exact data comparison, tamper hold; fictional only")
print("BFIT_FREE_PLAN_STALE_BACKUP_EVIDENCE_PASS; historical restore resurrected fictional row, independent current fence detects mismatch; no restore admission")
