#!/usr/bin/env bash
# CI-only container with synthetic credentials; never accept a host/DB URL.
set -euo pipefail
: "${PG_CONTAINER:?disposable service container required}"
root="$(cd "$(dirname "$0")" && pwd)"
pg() {
  local user="$1"; shift
  local pw=local-test-only
  if [[ "$user" == postgres ]]; then pw=local-admin-only; fi
  docker exec -i -e PGPASSWORD="$pw" "$PG_CONTAINER" psql -X -h 127.0.0.1 -U "$user" -d coach_fixture -v ON_ERROR_STOP=1 -Atq "$@"
}
admin() { pg postgres "$@"; }
expect() { local user="$1" expected="$2" query="$3" result; result="$(pg "$user" -c "$query")"; [[ "$result" == "$expected" ]] || { printf 'Unexpected result: %s expected %s got %s\n' "$user" "$expected" "$result"; exit 1; }; }
deny() { if pg "$1" -c "$2" >/tmp/bfit-coach-denial.log 2>&1; then echo 'unexpected privilege'; exit 1; fi; grep -Eq 'permission denied|must be member' /tmp/bfit-coach-denial.log; }
schema=bf_coach_rehearsal
coach=bf_fixture_coach
athlete=bf_fixture_athlete
paid=bf_fixture_paid
admin -c 'SHOW server_version;'
admin < "$root/connected-postgres-fixture.sql"
expect postgres t "SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='$schema.training'::regclass"
expect postgres 0 "SELECT count(*) FROM pg_roles WHERE rolname LIKE 'bf_fixture_%' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)"
for actor in "$coach" "$athlete" "$paid"; do
 deny "$actor" "SELECT * FROM $schema.training"
 deny "$actor" "SELECT * FROM $schema.resource_grant"
 deny "$actor" "UPDATE $schema.resource_grant SET active=true"
 deny "$actor" "SET ROLE bf_fixture_reader"
 deny "$actor" "SELECT $schema.permitted('tenant-a','team-a','day-1','$athlete','view-performance','coach')"
done
expect "$coach" 1 "SELECT $schema.probe_rls()"
expect "$athlete" 4 "SELECT $schema.probe_rls()"
expect "$paid" 0 "SELECT $schema.probe_rls()"
expect "$coach" '{"sets": 2}' "SELECT * FROM $schema.read_training('team-a','day-1','$athlete','view-assignment','team')"
expect "$coach" 0 "SELECT count(*) FROM $schema.read_training('team-a','day-1','$athlete','view-performance','coach')"
expect "$athlete" '{"reps": 7}' "SELECT * FROM $schema.read_training('team-a','day-1','$athlete','view-performance','athlete')"
expect "$athlete" 0 "SELECT count(*) FROM $schema.read_training('team-a','day-1','$athlete','view-performance','coach')"
expect "$athlete" 0 "SELECT count(*) FROM $schema.read_training('team-a','day-1','fixture-other-athlete','view-performance','athlete')"
expect "$paid" 0 "SELECT count(*) FROM $schema.read_training('team-a','day-1','$athlete','view-assignment','coach')"
# Actor spoofing via a mutable connection setting must not matter.
expect "$paid" 0 "SET request.jwt.claim.sub='$coach'; SELECT $schema.probe_rls()"
admin -c "INSERT INTO $schema.resource_grant VALUES ('team-a','$coach','$athlete','day-1','view-performance',1,1,true,statement_timestamp()+interval '1 hour')"
expect "$coach" 2 "SELECT $schema.probe_rls()"
expect "$coach" '{"reps": 7}' "SELECT * FROM $schema.read_training('team-a','day-1','$athlete','view-performance','team')"
for query in "('team-b','day-1','$athlete','view-performance','team')" "('team-a','day-2','$athlete','view-performance','coach')" "('team-a','day-1','fixture-other-athlete','view-performance','coach')" "('team-a','day-1','$athlete','export','coach')"; do expect "$coach" 0 "SELECT count(*) FROM $schema.read_training$query"; done
# Export requires a separate action AND performance visibility.
expect "$coach" 0 "SELECT count(*) FROM $schema.export_performance('team-a','day-1','$athlete','team')"
expect "$athlete" '{"reps": 7}' "SELECT * FROM $schema.export_performance('team-a','day-1','$athlete','athlete')"
admin -c "INSERT INTO $schema.resource_grant VALUES ('team-a','$coach','$athlete','day-1','export-performance',1,1,true,statement_timestamp()+interval '1 hour')"
expect "$coach" '{"reps": 7}' "SELECT * FROM $schema.export_performance('team-a','day-1','$athlete','team')"
expect "$coach" 0 "SELECT count(*) FROM $schema.export_performance('team-b','day-1','$athlete','team')"
expect "$paid" 0 "SELECT count(*) FROM $schema.export_performance('team-a','day-1','$athlete','team')"
# Fresh request after committed revocation; self-access remains intact.
admin -c "UPDATE $schema.resource_grant SET active=false WHERE action='view-performance'"
expect "$coach" 1 "SELECT $schema.probe_rls()"
expect "$athlete" 4 "SELECT $schema.probe_rls()"
expect "$coach" 0 "SELECT count(*) FROM $schema.export_performance('team-a','day-1','$athlete','team')"
expect "$athlete" '{"reps": 7}' "SELECT * FROM $schema.export_performance('team-a','day-1','$athlete','athlete')"
admin -c "UPDATE $schema.resource_grant SET active=true; UPDATE $schema.membership SET epoch=2 WHERE workspace='team-a' AND actor='$coach'"
expect "$coach" 0 "SELECT $schema.probe_rls()"
admin -c "UPDATE $schema.membership SET epoch=1 WHERE actor='$coach'; UPDATE $schema.login_session SET expires=statement_timestamp()-interval '1 second' WHERE actor='$coach'"
expect "$coach" 0 "SELECT $schema.probe_rls()"
admin -c "UPDATE $schema.login_session SET expires=statement_timestamp()+interval '1 hour' WHERE actor='$coach'; UPDATE $schema.account SET epoch=2 WHERE actor='$coach'"
expect "$coach" 0 "SELECT $schema.probe_rls()"
admin -c "UPDATE $schema.account SET epoch=1 WHERE actor='$coach'; UPDATE $schema.login_session SET active=false WHERE actor='$coach'"
expect "$coach" 0 "SELECT $schema.probe_rls()"
expect "$athlete" 4 "SELECT $schema.probe_rls()"
expect postgres 5 "SELECT count(*) FROM $schema.training"
admin -c "DROP FUNCTION $schema.probe_rls(); DROP SCHEMA $schema CASCADE; DROP ROLE bf_fixture_coach,bf_fixture_athlete,bf_fixture_paid,bf_fixture_reader,bf_fixture_policy,bf_fixture_data"
echo 'BFIT_COACH_POSTGRES_RLS_REHEARSAL_PASS actual restricted logins, independent action grants, forced RLS, minimized scoped reads, committed expiry and revocation; disposable only'
