"""Build exact customer SQL deployment candidate from reviewed sources.
No network, database execution, secrets, live account creation or activation.
Run the output in ONE atomic migration transaction only after qualification.
"""
from pathlib import Path
import sys,hashlib
ROOT=Path(__file__).resolve().parent
FILES=(
 "customer-account-session-candidate.sql",
 "customer-account-control-candidate.sql",
 "customer-account-gateway-role-candidate.sql",
 "customer-own-account-lookup-candidate.sql",
 "customer-native-first-link-candidate.sql",
 "customer-native-increment-candidate.sql",
 "customer-native-write-gateway-candidate.sql",
 "customer-native-receipt-reader-candidate.sql",
 "customer-native-history-reader-candidate.sql",
 "customer-native-family-addition-candidate.sql",
)
PRE="""-- BFit customer deployment: dormant by construction.
-- Preserve existing QA data, roles and endpoints. No credentials or login roles.
DO $preflight$
DECLARE relation text; r record;
BEGIN
 IF to_regclass('bfit_account.customer_release_gate') IS NOT NULL
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_customer_%')
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%')
 THEN RAISE EXCEPTION 'customer deployment already present or drifted'; END IF;
 FOREACH relation IN ARRAY ARRAY['bfit_account.identity','bfit_training_candidate.consent','bfit_training_candidate.head','bfit_training_candidate.anchor','bfit_training_candidate.event','bfit_training_candidate.initial_receipt'] LOOP
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE oid=to_regclass(relation) AND relrowsecurity AND relforcerowsecurity) THEN RAISE EXCEPTION 'expected protected relation missing'; END IF;
 END LOOP;
 IF (SELECT count(*) FROM pg_roles WHERE rolname IN ('bfit_account_enroller','bfit_training_controller','bfit_training_linker','bfit_training_writer') AND NOT (rolcanlogin OR rolsuper OR rolbypassrls OR rolinherit OR rolcreaterole OR rolcreatedb OR rolreplication))<>4 THEN RAISE EXCEPTION 'restricted owner drift'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='bfit_training_candidate.anchor'::regclass AND contype='f' AND pg_get_constraintdef(oid)='FOREIGN KEY (account_id, event_revision, digest) REFERENCES bfit_training_candidate.event(account_id, revision, next_digest)') THEN RAISE EXCEPTION 'hosted checkpoint foreign key missing'; END IF;
END;
$preflight$;
"""
POST="""DO $postflight$
DECLARE f record; role_name text;
BEGIN
 IF (SELECT count(*) FROM bfit_account.customer_release_gate WHERE singleton AND NOT enabled)<>1 THEN RAISE EXCEPTION 'customer gate not dormant'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'bfit_customer_%' AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolinherit OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN RAISE EXCEPTION 'customer role unsafe'; END IF;
 FOR f IN SELECT p.oid FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='bfit_account' AND p.proname LIKE 'customer_%' LOOP
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role','authenticator'] LOOP
   IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=role_name) AND has_function_privilege(role_name,f.oid,'EXECUTE') THEN RAISE EXCEPTION 'unexpected API execution grant'; END IF;
  END LOOP;
 END LOOP;
END;
$postflight$;
"""
def build():
 parts=[PRE]
 for name in FILES:
    source=(ROOT/name).read_text(encoding="utf-8")
    if name==FILES[0]:
        marker="INSERT INTO bfit_account.customer_release_gate(singleton) VALUES(true);"
        assert source.count(marker)==1
        source=source.replace(marker,"INSERT INTO bfit_account.customer_release_gate(singleton,enabled) VALUES(true,false);")
    parts.append("-- source: "+name+" sha256="+hashlib.sha256(source.encode()).hexdigest()+"\n"+source)
 return "\n".join([*parts,POST])
if __name__=="__main__":
 sys.stdout.write(build())
