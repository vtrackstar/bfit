"""Owner-attended, read-only PREINSTALL deletion baseline capture.
Only for the exact currently dormant schema with zero fences/receipts.
Never use as a post-install ledger writer or restore admission.
No raw identifiers, credential values, database writes or deployment.
"""
import argparse,hashlib,json,os,shutil,subprocess,tempfile
from pathlib import Path
from datetime import datetime,timezone
PROJECT="plymigufepnnlzgybpuh"
HOST="aws-2-us-east-1.pooler.supabase.com"
CA_SHA="700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7"
ZERO=("openGates","pilotSubjects","enabledConsent","deletionFences","erasureReceipts","nonretiredCredentials")
SQL="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL row_security=off;
SELECT jsonb_build_object(
 'capturedAtMs',floor(extract(epoch FROM clock_timestamp())*1000)::bigint,
 'pgMajor',current_setting('server_version_num')::int/10000,
 'readOnly',current_setting('transaction_read_only')='on',
 'operator',current_user='postgres' OR current_user='postgres.'||'plymigufepnnlzgybpuh',
 'gateRows',(SELECT count(*) FROM bfit_account.customer_release_gate WHERE singleton),
 'gateRevision',(SELECT max(revision) FROM bfit_account.customer_release_gate WHERE singleton),
 'openGates',(SELECT count(*) FROM bfit_account.customer_release_gate WHERE enabled OR owner_pilot_enabled),
 'pilotSubjects',(SELECT count(*) FROM bfit_account.customer_release_gate WHERE owner_pilot_subject IS NOT NULL),
 'enabledConsent',(SELECT count(*) FROM bfit_training_candidate.consent WHERE enabled),
 'deletionFences',(SELECT count(*) FROM bfit_account.identity WHERE lifecycle='deletion-review'),
 'erasureReceipts',(SELECT count(*) FROM bfit_training_candidate.erasure_receipt),
 'nonretiredCredentials',(SELECT count(*) FROM bfit_customer_state.credential WHERE state<>'retired' OR nonce IS NOT NULL OR ciphertext IS NOT NULL),
 'preinstall',to_regnamespace('bfit_deletion_job') IS NULL AND to_regclass('bfit_training_candidate.customer_journal') IS NULL
 AND NOT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='bfit_account' AND table_name='customer_release_gate' AND column_name='restricted_trial_enabled')
);
COMMIT;"""
def digest(b):return hashlib.sha256(b).hexdigest()
def canonical(v):return (json.dumps(v,sort_keys=True,separators=(",",":"),ensure_ascii=True,allow_nan=False)+"\n").encode("ascii")
def validate(v,generation,now):
    expected=set(ZERO)|{"capturedAtMs","pgMajor","readOnly","operator","gateRows","gateRevision","preinstall"}
    if type(v) is not dict or set(v)!=expected:raise ValueError("unexpected snapshot")
    if any(type(v[k]) is not int or v[k]!=0 for k in ZERO):raise ValueError("nonempty or open baseline; use separately reviewed ledger")
    if any(v[k] is not True for k in ("readOnly","operator","preinstall")):raise ValueError("operator or schema mismatch")
    if type(v["pgMajor"]) is not int or v["pgMajor"]!=17 or type(v["gateRows"]) is not int or v["gateRows"]!=1:raise ValueError("baseline mismatch")
    if type(v["gateRevision"]) is not int or v["gateRevision"]<0 or type(v["capturedAtMs"]) is not int or not now-120000<=v["capturedAtMs"]<=now+30000:raise ValueError("snapshot age or revision")
    if type(generation) is not int or generation<1:raise ValueError("independent generation required")
    return canonical(dict(scope="bfit-preinstall-empty-deletion-baseline-v1",project=PROJECT,generation=generation,snapshot=v,fences=[],erasures=[],restoreAdmission=False))
def test():
    n=1800000000000
    v=dict(capturedAtMs=n,pgMajor=17,readOnly=True,operator=True,gateRows=1,gateRevision=0,preinstall=True,**dict.fromkeys(ZERO,0))
    raw=validate(v,1,n)
    assert json.loads(raw)["fences"]==[] and json.loads(raw)["restoreAdmission"] is False
    for change in [dict(openGates=1),dict(erasureReceipts=1),dict(deletionFences=1),dict(nonretiredCredentials=1),dict(preinstall=False),dict(operator=False),dict(capturedAtMs=n-120001),dict(enabledConsent=False),dict(gateRows=0)]:
        try:validate(dict(v,**change),1,n)
        except ValueError:pass
        else:raise AssertionError("invalid baseline accepted")
    print("BFIT_PREINSTALL_LEDGER_VALIDATOR_PASS; synthetic input only")
def run(args,**kw):
    r=subprocess.run(args,check=False,**kw)
    if r.returncode:raise RuntimeError("local operation failed")
    return r.stdout
def now_ms():return int(datetime.now(timezone.utc).timestamp()*1000)
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--self-test",action="store_true")
    p.add_argument("--generation",type=int)
    p.add_argument("--encrypted-workspace-confirmed",action="store_true")
    a=p.parse_args()
    if a.self_test:test();return
    if os.name!="nt" or not a.encrypted_workspace_confirmed or a.generation is None or a.generation<1:
        p.error("HOLD: Windows encrypted workspace and independently established generation required")
    root=Path(os.environ["LOCALAPPDATA"])
    ca=Path(os.environ["USERPROFILE"])/"Downloads"/"prod-ca-2021.crt"
    if digest(ca.read_bytes())!=CA_SHA:raise RuntimeError("CA digest mismatch")
    psql=Path(r"C:\Program Files\PostgreSQL\17\bin\psql.exe")
    gpg=shutil.which("gpg.exe");gpgconf=shutil.which("gpgconf.exe")
    if not psql.is_file() or not gpg or not gpgconf:raise RuntimeError("existing tools missing")
    # Ignore inherited libpq service, credentials, hostaddr and options.
    env={k:v for k,v in os.environ.items() if not k.upper().startswith("PG")}
    env.update(PGSSLROOTCERT=str(ca),PGCONNECT_TIMEOUT="10")
    conn=f"host={HOST} port=5432 dbname=postgres user=postgres.{PROJECT} sslmode=verify-full"
    print("Use the existing database password at the psql prompt. No records will be displayed.",flush=True)
    raw=run([str(psql),"-X","-qAt","-W","-v","ON_ERROR_STOP=1","-d",conn,"-c",SQL],env=env,stdout=subprocess.PIPE)
    record=validate(json.loads(raw),a.generation,now_ms())
    # No plaintext file. Encryption secret must be separate from archive
    # secret and held independently; this is not an automatically trusted signer.
    with tempfile.TemporaryDirectory(prefix="BFit-Ledger-",dir=root) as tmp:
        work=Path(tmp);seal=work/"seal";fresh=work/"fresh"
        seal.mkdir();fresh.mkdir()
        out=work/"baseline.gpg"
        try:
            print("Enter a NEW high-entropy ledger passphrase, separate from the backup passphrase.",flush=True)
            run([gpg,"--homedir",str(seal),"--no-symkey-cache","--cipher-algo","AES256","--output",str(out),"--symmetric"],input=record)
            print("Re-enter the ledger passphrase in the fresh GPG home.",flush=True)
            restored=run([gpg,"--homedir",str(fresh),"--no-symkey-cache","--decrypt",str(out)],stdout=subprocess.PIPE)
            if restored!=record:raise RuntimeError("ledger mismatch")
            dest=Path(tempfile.mkdtemp(prefix="BFit-Encrypted-Ledger-",dir=root))/"baseline.gpg"
            shutil.move(out,dest)
            cipher_hash=digest(dest.read_bytes())
        finally:
            for home in (seal,fresh):
                subprocess.run([gpgconf,"--homedir",str(home),"--kill","all"],check=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    print("PREINSTALL_EMPTY_LEDGER_LOCAL_PASS")
    print("Encrypted ledger:",dest)
    print("Ciphertext SHA256:",cipher_hash)
    print("Independent trust anchor: generation",a.generation,"record SHA256",digest(record))
    print("Preserve the trust anchor and ledger passphrase independently of the backup store. Verify a downloaded encrypted ledger copy. This is baseline capture only; not a full recovery or future deletion ledger.")
if __name__=="__main__":
    try:main()
    except (ValueError,OSError,RuntimeError,subprocess.SubprocessError):
        raise SystemExit("HOLD: baseline capture or verification failed; no hosted write. Do not retry blindly.")
