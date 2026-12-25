#!/usr/bin/env bash
# Disposable real Auth on a standard public-repo runner. No hosted project, keys or email.
set -euo pipefail
export PG_CONTAINER=bfit-real-auth-db
export AUTH_CONTAINER=bfit-real-auth
export MAIL_CONTAINER=bfit-real-auth-mail
NETWORK=bfit-real-auth-isolated
NODE_CONTAINER=bfit-real-auth-node-source
NODE_TMP="$(mktemp -d)"
cleanup() {
  docker rm -f "$AUTH_CONTAINER" "$MAIL_CONTAINER" "$PG_CONTAINER" "$NODE_CONTAINER" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
  rm -rf "$NODE_TMP"
}
trap cleanup EXIT
# Fixed versions, pulled before isolated network setup. No external calls from services.
docker pull postgres:17@sha256:00bac32e99d4924150fa2a55aa5ae7ef0cea493b04f9484af55219ca20152a57
docker pull supabase/gotrue:v2.200.0@sha256:d802683e59043f37d2e08be01cdbdc496f0003d971b0baff6963060180cc601e
docker pull ghcr.io/axllent/mailpit:v1.33.1@sha256:aef2aacc11f075ec0fb6874275ee4a421e688e11a96ebb296134d1735c7761ce
docker pull node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e
docker create --name "$NODE_CONTAINER" --network none node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e >/dev/null
docker cp "$NODE_CONTAINER:/usr/local/bin/node" "$NODE_TMP/node"
# Install the exact driver before creating the isolated service network.
npm install --prefix "$NODE_TMP/pg" --save-exact --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org pg@8.23.1
docker network create --internal "$NETWORK" >/dev/null
docker run -d --name "$PG_CONTAINER" --network "$NETWORK" --log-driver=none \
  -e POSTGRES_PASSWORD=disposable_fixture_only postgres:17@sha256:00bac32e99d4924150fa2a55aa5ae7ef0cea493b04f9484af55219ca20152a57 >/dev/null
for i in $(seq 1 60); do
  if docker exec "$PG_CONTAINER" pg_isready -h 127.0.0.1 -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$PG_CONTAINER" pg_isready -h 127.0.0.1 -U postgres >/dev/null
docker exec -i "$PG_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
CREATE ROLE supabase_admin LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS;
CREATE ROLE supabase_auth_admin LOGIN NOINHERIT CREATEROLE NOREPLICATION PASSWORD 'disposable_fixture_only';
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
GRANT CREATE ON DATABASE postgres TO supabase_auth_admin;
ALTER ROLE supabase_auth_admin SET search_path=auth;
SQL
docker run -d --name "$MAIL_CONTAINER" --network "$NETWORK" --log-driver=none \
  ghcr.io/axllent/mailpit:v1.33.1@sha256:aef2aacc11f075ec0fb6874275ee4a421e688e11a96ebb296134d1735c7761ce >/dev/null
# Generate a disposable asymmetric signing key and fallback symmetric secret.
# They are never printed or saved as artifacts. No actual project keys.
export GOTRUE_JWT_KEYS
GOTRUE_JWT_KEYS="$(node -e 'const {generateKeyPairSync}=require("node:crypto");const {privateKey}=generateKeyPairSync("ec",{namedCurve:"P-256"});process.stdout.write(JSON.stringify([{...privateKey.export({format:"jwk"}),kid:"fixture-es256",alg:"ES256",use:"sig",key_ops:["sign"]}]))')"
export GOTRUE_JWT_SECRET
GOTRUE_JWT_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')"
docker run -d --name "$AUTH_CONTAINER" --network "$NETWORK" --log-driver=json-file --log-opt max-size=1m --log-opt max-file=1 \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e PORT=9999 \
  -e API_EXTERNAL_URL=http://bfit-real-auth:9999 \
  -e GOTRUE_DB_DRIVER=postgres \
  -e DATABASE_URL=postgres://supabase_auth_admin:disposable_fixture_only@"$PG_CONTAINER":5432/postgres?sslmode=disable \
  -e DB_NAMESPACE=auth \
  -e GOTRUE_JWT_SECRET -e GOTRUE_JWT_KEYS \
  -e GOTRUE_JWT_ISSUER=https://fictional.supabase.co/auth/v1 \
  -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_EXP=60 \
  -e GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true \
  -e GOTRUE_SITE_URL=http://bfit-real-auth:9999/callback \
  -e GOTRUE_URI_ALLOW_LIST=http://bfit-real-auth:9999/callback \
  -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  -e GOTRUE_MAILER_AUTOCONFIRM=false \
  -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
  -e GOTRUE_SMTP_HOST="$MAIL_CONTAINER" -e GOTRUE_SMTP_PORT=1025 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=fixture@example.com -e GOTRUE_SMTP_SENDER_NAME=BFITFixture \
  -e GOTRUE_SMTP_MAX_FREQUENCY=1s -e GOTRUE_RATE_LIMIT_EMAIL_SENT=100 \
  -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify -e GOTRUE_MAILER_URLPATHS_RECOVERY=/verify \
  supabase/gotrue:v2.200.0@sha256:d802683e59043f37d2e08be01cdbdc496f0003d971b0baff6963060180cc601e >/dev/null
unset GOTRUE_JWT_KEYS GOTRUE_JWT_SECRET
# Execute the tests from the disposable DB container, which already has psql.
# Only copy the Node executable and repository test sources, never mount Docker socket.
docker cp "$NODE_TMP/node" "$PG_CONTAINER:/tmp/bfit-node"
docker cp technical/connected-personal "$PG_CONTAINER:/tmp/bfit-connected-personal"
docker cp "$NODE_TMP/pg/node_modules" "$PG_CONTAINER:/tmp/node_modules"
docker exec "$PG_CONTAINER" mkdir -p /tmp/workout-import /tmp/nutrition /tmp/personal-migration
for f in guest-authority-snapshot-validator.mjs personal-records.mjs workout-engine-contract.mjs workout-engine-execution-candidate.mjs history-comparison-fingerprint.mjs history-comparison-snapshot.mjs history-conflict-review.mjs history-duplicate-review.mjs history-exercise-mapping.mjs history-import-workflow.mjs history-integration-candidate.mjs history-ledger-candidate.mjs history-manual-review.mjs history-progress-projection.mjs history-record-draft.mjs history-report-appendix.mjs history-text-inventory.mjs history-text-review.mjs history-typed-clarification.mjs; do docker cp "technical/workout-import/$f" "$PG_CONTAINER:/tmp/workout-import/$f"; done
for f in nutrition-authority-bridge.mjs nutrition-local-adapter.mjs nutrition-core.mjs diary-core.mjs diary-storage-contract.mjs habit-core.mjs; do docker cp "technical/nutrition/$f" "$PG_CONTAINER:/tmp/nutrition/$f"; done
for f in portable-migration.mjs encrypted-portable-migration.mjs; do docker cp "technical/personal-migration/$f" "$PG_CONTAINER:/tmp/personal-migration/$f"; done
docker exec -u postgres "$PG_CONTAINER" /tmp/bfit-node --version
probe() { docker exec -u postgres "$PG_CONTAINER" /tmp/bfit-node -e 'fetch(process.argv[1],{signal:AbortSignal.timeout(1500)}).then(r=>{if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})' "$1"; }
for i in $(seq 1 90); do
  if probe http://bfit-real-auth:9999/health >/dev/null 2>&1 && probe http://bfit-real-auth-mail:8025/api/v1/messages >/dev/null 2>&1; then break; fi
  if [ "$(docker inspect -f '{{.State.Running}}' "$AUTH_CONTAINER")" != true ]; then break; fi
  sleep 1
done
if ! probe http://bfit-real-auth:9999/health >/dev/null; then
  # Only before any user/email/token requests. Extract allowlisted startup
  # error metadata, never dump environment, raw logs or generated keys.
  docker inspect -f 'Auth container status={{.State.Status}} exit={{.State.ExitCode}}' "$AUTH_CONTAINER"
  docker logs "$AUTH_CONTAINER" 2>&1 | node -e 'let s="";process.stdin.on("data",v=>s+=v);process.stdin.on("end",()=>{for(const l of s.split("\n").slice(-30)){try{const v=JSON.parse(l);const msg=String(v.msg??"");const err=String(v.error??"");const patterns=[/SQLSTATE [A-Z0-9]{5}/g,/permission denied for [a-z_ ]{1,60}/gi,/relation "[a-z_.]+" does not exist/gi,/required key [A-Z_]+ missing/gi,/no signing key detected/gi,/multiple signing keys detected/gi,/failed to (?:connect|initialize|run|load|open|apply)[a-z ]{0,35}/gi,/sslmode/gi,/server does not support SSL/gi,/migration[^0-9]*[0-9]{8,14}/gi,/invalid input syntax/gi,/cannot assign requested address/gi];const safe=patterns.flatMap(p=>(msg+" "+err).match(p)??[]);if(safe.length)console.log("Auth startup:",safe.join("; "));else if(["fatal","error"].includes(v.level))console.log("Auth startup:",v.level,"(unclassified)");}catch{}}})'
  exit 1
fi
probe http://bfit-real-auth-mail:8025/api/v1/messages >/dev/null
echo 'PASS isolated Auth and email-capture readiness (no hosted services)'
docker exec -u postgres -e BFIT_DISPOSABLE_AUTH_FIXTURE=1 "$PG_CONTAINER" /tmp/bfit-node --experimental-sqlite /tmp/bfit-connected-personal/real-auth.test.mjs
