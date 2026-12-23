#!/usr/bin/env bash
# Disposable real Auth on a standard public-repo runner. No hosted project, keys or email.
set -euo pipefail
export PG_CONTAINER=bfit-real-auth-db
export AUTH_CONTAINER=bfit-real-auth
export MAIL_CONTAINER=bfit-real-auth-mail
NETWORK=bfit-real-auth-isolated
cleanup() {
  docker rm -f "$AUTH_CONTAINER" "$MAIL_CONTAINER" "$PG_CONTAINER" >/dev/null 2>&1 || true
  docker network rm "$NETWORK" >/dev/null 2>&1 || true
}
trap cleanup EXIT
# Fixed versions, pulled before isolated network setup. No external calls from services.
docker pull postgres:17
docker pull supabase/gotrue:v2.200.0
docker pull ghcr.io/axllent/mailpit:v1.33.1
docker network create --internal "$NETWORK" >/dev/null
docker run -d --name "$PG_CONTAINER" --network "$NETWORK" --log-driver=none \
  -e POSTGRES_PASSWORD=disposable_fixture_only postgres:17 >/dev/null
for i in $(seq 1 60); do
  if docker exec "$PG_CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then break; fi
  sleep 1
done
docker exec "$PG_CONTAINER" pg_isready -U postgres >/dev/null
docker exec -i "$PG_CONTAINER" psql -U postgres -v ON_ERROR_STOP=1 >/dev/null <<'SQL'
CREATE ROLE supabase_admin LOGIN CREATEROLE CREATEDB REPLICATION BYPASSRLS;
CREATE ROLE supabase_auth_admin LOGIN NOINHERIT CREATEROLE NOREPLICATION PASSWORD 'disposable_fixture_only';
CREATE SCHEMA auth AUTHORIZATION supabase_auth_admin;
GRANT CREATE ON DATABASE postgres TO supabase_auth_admin;
ALTER ROLE supabase_auth_admin SET search_path=auth;
SQL
docker run -d --name "$MAIL_CONTAINER" --network "$NETWORK" --log-driver=none \
  -p 127.0.0.1:58025:8025 ghcr.io/axllent/mailpit:v1.33.1 >/dev/null
# Generate a disposable asymmetric signing key and fallback symmetric secret.
# They are never printed or saved as artifacts. No actual project keys.
export GOTRUE_JWT_KEYS
GOTRUE_JWT_KEYS="$(node -e 'const {generateKeyPairSync}=require("node:crypto");const {privateKey}=generateKeyPairSync("ec",{namedCurve:"P-256"});process.stdout.write(JSON.stringify([{...privateKey.export({format:"jwk"}),kid:"fixture-es256",alg:"ES256",use:"sig",key_ops:["sign"]}]))')"
export GOTRUE_JWT_SECRET
GOTRUE_JWT_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(48).toString("hex"))')"
docker run -d --name "$AUTH_CONTAINER" --network "$NETWORK" --log-driver=json-file --log-opt max-size=1m --log-opt max-file=1 \
  -p 127.0.0.1:59999:9999 \
  -e GOTRUE_API_HOST=0.0.0.0 -e GOTRUE_API_PORT=9999 -e PORT=9999 \
  -e API_EXTERNAL_URL=http://127.0.0.1:59999 \
  -e GOTRUE_DB_DRIVER=postgres \
  -e DATABASE_URL=postgres://supabase_auth_admin:disposable_fixture_only@"$PG_CONTAINER":5432/postgres?sslmode=disable \
  -e DB_NAMESPACE=auth \
  -e GOTRUE_JWT_SECRET -e GOTRUE_JWT_KEYS \
  -e GOTRUE_JWT_ISSUER=https://fictional.supabase.co/auth/v1 \
  -e GOTRUE_JWT_AUD=authenticated -e GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated \
  -e GOTRUE_JWT_ADMIN_ROLES=service_role -e GOTRUE_JWT_EXP=60 \
  -e GOTRUE_SECURITY_REFRESH_TOKEN_ROTATION_ENABLED=true \
  -e GOTRUE_SITE_URL=http://127.0.0.1:59999/callback \
  -e GOTRUE_URI_ALLOW_LIST=http://127.0.0.1:59999/callback \
  -e GOTRUE_DISABLE_SIGNUP=false -e GOTRUE_EXTERNAL_EMAIL_ENABLED=true \
  -e GOTRUE_MAILER_AUTOCONFIRM=false \
  -e GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED=true \
  -e GOTRUE_SMTP_HOST="$MAIL_CONTAINER" -e GOTRUE_SMTP_PORT=1025 \
  -e GOTRUE_SMTP_ADMIN_EMAIL=fixture@example.com -e GOTRUE_SMTP_SENDER_NAME=BFITFixture \
  -e GOTRUE_SMTP_MAX_FREQUENCY=1s -e GOTRUE_RATE_LIMIT_EMAIL_SENT=100 \
  -e GOTRUE_MAILER_URLPATHS_CONFIRMATION=/verify -e GOTRUE_MAILER_URLPATHS_RECOVERY=/verify \
  supabase/gotrue:v2.200.0 >/dev/null
unset GOTRUE_JWT_KEYS GOTRUE_JWT_SECRET
for i in $(seq 1 90); do
  if curl -fsS --max-time 2 http://127.0.0.1:59999/health >/dev/null 2>&1 && curl -fsS --max-time 2 http://127.0.0.1:58025/api/v1/messages >/dev/null 2>&1; then break; fi
  if [ "$(docker inspect -f '{{.State.Running}}' "$AUTH_CONTAINER")" != true ]; then break; fi
  sleep 1
done
if ! curl -fsS --max-time 3 http://127.0.0.1:59999/health >/dev/null; then
  # Only before any user/email/token requests. Extract allowlisted startup
  # error metadata, never dump environment, raw logs or generated keys.
  docker inspect -f 'Auth container status={{.State.Status}} exit={{.State.ExitCode}}' "$AUTH_CONTAINER"
  docker logs "$AUTH_CONTAINER" 2>&1 | node -e 'let s="";process.stdin.on("data",v=>s+=v);process.stdin.on("end",()=>{for(const l of s.split("\n").slice(-30)){try{const v=JSON.parse(l);const msg=String(v.msg??"");const err=String(v.error??"");const patterns=[/SQLSTATE [A-Z0-9]{5}/g,/permission denied for [a-z_ ]{1,60}/gi,/relation "[a-z_.]+" does not exist/gi,/required key [A-Z_]+ missing/gi,/no signing key detected/gi,/multiple signing keys detected/gi,/failed to (?:connect|initialize|run|load|open|apply)[a-z ]{0,35}/gi,/sslmode/gi,/server does not support SSL/gi,/migration[^0-9]*[0-9]{8,14}/gi,/invalid input syntax/gi,/cannot assign requested address/gi];const safe=patterns.flatMap(p=>(msg+" "+err).match(p)??[]);if(safe.length)console.log("Auth startup:",safe.join("; "));else if(["fatal","error"].includes(v.level))console.log("Auth startup:",v.level,"(unclassified)");}catch{}}})'
  exit 1
fi
curl -fsS --max-time 3 http://127.0.0.1:58025/api/v1/messages >/dev/null
echo 'PASS isolated Auth and email-capture readiness (no hosted services)'
node --experimental-sqlite technical/connected-personal/real-auth.test.mjs
