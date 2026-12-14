"""Read-only owner review of the independent preinstall ledger vs isolated recovery.
No hosted connection, restore, file replacement, credential revival or release.
A narrow empty-ledger match is NOT complete managed-provider recovery.
"""
import argparse, hashlib, importlib.util, json, os, re, shutil, subprocess, tempfile
from pathlib import Path

EXPECTED_CIPHER="3362d56113947e89703e375e154a62dd4a20514ff27127adb5b4f66b2fe97163"
EXPECTED_RECORD="c442d5d4d308400fdbadc0be32f88b257379bf4e18d19deb800fa609736823c9"
EXPECTED_GENERATION=1
spec=importlib.util.spec_from_file_location("capture_baseline",Path(__file__).with_name("capture-preinstall-deletion-baseline.py"))
capture=importlib.util.module_from_spec(spec)
spec.loader.exec_module(capture)
SQL="""BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL row_security=off;
SELECT jsonb_build_object(
 'clusterDirectory',current_setting('data_directory'),
 'listenAddresses',current_setting('listen_addresses'),
 'database',current_database(),
 'port',inet_server_port(),
 'loopback',inet_server_addr()='127.0.0.1'::inet,
 'pgMajor',current_setting('server_version_num')::int/10000,
 'readOnly',current_setting('transaction_read_only')='on',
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

def sha(b):return hashlib.sha256(b).hexdigest()
def review_record(raw, generation, anchor):
    if generation!=EXPECTED_GENERATION or anchor.lower()!=EXPECTED_RECORD or sha(raw)!=anchor.lower():
        raise ValueError("independent anchor mismatch")
    q=json.loads(raw)
    # Reuse the exact original capture validator with the recorded capture
    # time, not today's time. This verifies historical form; it cannot
    # establish present-day freshness or latest external generation.
    expected=capture.validate(q["snapshot"],generation,q["snapshot"]["capturedAtMs"])
    if expected!=raw:raise ValueError("ledger is not exact canonical captured record")
    return q["snapshot"]

def reconcile(local, recorded):
    keys=set(capture.ZERO)|{"loopback","pgMajor","readOnly","gateRows","gateRevision","preinstall"}
    if type(local) is not dict or set(local)!=keys:raise ValueError("local inventory incomplete")
    if any(local[k] is not True for k in ("loopback","readOnly","preinstall")):raise ValueError("local scope not admitted")
    if type(local["pgMajor"]) is not int or local["pgMajor"]!=17 or type(local["gateRows"]) is not int or local["gateRows"]!=1:raise ValueError("local version or gate mismatch")
    if any(type(local[k]) is not int or local[k]!=recorded[k] for k in capture.ZERO):raise ValueError("fence, consent or credential mismatch")
    # Equality required for this exact preinstall checkpoint; do not
    # silently reconcile a different gate revision or alter recovered data.
    if type(local["gateRevision"]) is not int or local["gateRevision"]!=recorded["gateRevision"]:raise ValueError("gate revision mismatch")
    return True

def verify_cluster(local, expected_dir):
    if not isinstance(local,dict):raise ValueError("local inventory incomplete")
    if local.pop("database",None)!="postgres" or local.pop("port",None)!=55432 or local.pop("listenAddresses",None)!="127.0.0.1":
        raise ValueError("isolated cluster connection mismatch")
    directory=local.pop("clusterDirectory",None)
    if not isinstance(directory,str) or Path(directory).resolve()!=Path(expected_dir).resolve():
        raise ValueError("isolated cluster directory mismatch")
    return local

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--downloaded-ledger",type=Path,required=True)
    p.add_argument("--generation",type=int,required=True)
    p.add_argument("--independent-record-sha256",required=True)
    p.add_argument("--local-database",required=True)
    p.add_argument("--local-port",type=int,required=True)
    p.add_argument("--encrypted-workspace-confirmed",action="store_true")
    p.add_argument("--isolated-recovery-confirmed",action="store_true")
    a=p.parse_args()
    if os.name!="nt" or not a.encrypted_workspace_confirmed or not a.isolated_recovery_confirmed:
        p.error("HOLD: confirmed encrypted Windows workspace and existing isolated recovery required")
    # The attended recovery was restored into the default database of a
    # separate cluster, not the installed Windows service. Admit only that
    # exact cluster on its explicitly observed loopback recovery port.
    if a.local_database!="postgres" or a.local_port!=55432:
        p.error("HOLD: expected isolated recovery postgres database on port 55432")
    expected_dir=Path(os.environ["LOCALAPPDATA"])/"BFit-Backup-20261213-222146"/"isolated-pg17"
    if (expected_dir/"PG_VERSION").read_text().strip()!="17":
        raise ValueError("expected recovery directory missing or version mismatch")
    if a.generation!=EXPECTED_GENERATION or a.independent_record_sha256.lower()!=EXPECTED_RECORD:
        raise ValueError("anchor mismatch")
    if sha(a.downloaded_ledger.read_bytes())!=EXPECTED_CIPHER:raise ValueError("downloaded ciphertext mismatch")
    gpg=shutil.which("gpg.exe");gpgconf=shutil.which("gpgconf.exe")
    psql=Path(r"C:\Program Files\PostgreSQL\17\bin\psql.exe")
    if not gpg or not gpgconf or not psql.is_file():raise ValueError("existing tools unavailable")
    # No plaintext ledger file. Use a fresh local GPG home, no cached
    # symmetric passphrase, and the independently recovered secret prompt.
    with tempfile.TemporaryDirectory(prefix="BFit-Ledger-Review-",dir=os.environ["LOCALAPPDATA"]) as tmp:
        try:
            print("Enter the independently recovered LEDGER passphrase at the GPG prompt.",flush=True)
            r=subprocess.run([gpg,"--homedir",tmp,"--no-symkey-cache","--decrypt",str(a.downloaded_ledger)],stdout=subprocess.PIPE,check=True)
            recorded=review_record(r.stdout,a.generation,a.independent_record_sha256)
        finally:
            subprocess.run([gpgconf,"--homedir",tmp,"--kill","all"],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,check=True)
    # Explicit loopback only. Ignore inherited PG host/service/options and
    # credential variables. Do not accept a connection URI or arbitrary SQL.
    env={k:v for k,v in os.environ.items() if not k.upper().startswith("PG")}
    env.update(PGCONNECT_TIMEOUT="5")
    conn=f"host=127.0.0.1 port={a.local_port} dbname={a.local_database} user=postgres sslmode=disable"
    print("Enter the isolated LOCAL PostgreSQL password if prompted. Never use the hosted password here.",flush=True)
    r=subprocess.run([str(psql),"-X","-qAt","-W","-v","ON_ERROR_STOP=1","-d",conn,"-c",SQL],env=env,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    if not reconcile(verify_cluster(json.loads(r.stdout),expected_dir),recorded):raise ValueError("reconciliation failed")
    print("PREINSTALL_EMPTY_LEDGER_ISOLATED_RECONCILIATION_PASS")
    print("Narrow historical baseline only. Current hosted freshness, independent custody, full provider recovery, installation and trial authorization remain separate.")

if __name__=="__main__":
    try:main()
    except (ValueError,KeyError,TypeError,OSError,subprocess.SubprocessError):
        raise SystemExit("HOLD: independent ledger or isolated inventory could not be reconciled. No restore or hosted write. Preserve the evidence; do not retry blindly.")
