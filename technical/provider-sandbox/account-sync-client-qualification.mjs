import assert from "node:assert/strict";
import { createBfitAccountSyncClient } from "./account-sync-client.mjs";

const ORIGIN = "https://bfit-app.trainwithbfit.workers.dev";
const CALLBACK = ORIGIN + "/bfit/account/callback";
const USER = { id: "123e4567-e89b-42d3-a456-426614174000", email: "owner@example.test", is_anonymous: false };
const TOKEN = "eyJhbGciOiJIUzI1NiJ9." + "a".repeat(48) + "." + "b".repeat(48);
const REFRESHED_TOKEN = "eyJhbGciOiJIUzI1NiJ9." + "c".repeat(48) + "." + "d".repeat(48);
class MemoryStorage {
  values = new Map();
  get length() { return this.values.size; }
  key(i) { return [...this.values.keys()][i] ?? null; }
  getItem(k) { return this.values.get(k) ?? null; }
  setItem(k, v) { this.values.set(k, String(v)); }
  removeItem(k) { this.values.delete(k); }
}
const storage = new MemoryStorage();
const requests = [];
let mode = "saved";
let refreshCalls = 0;
let snapshot = { status: "snapshot", revision: 0, digest: "a".repeat(64), records: {} };
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { "content-type": "application/json" }
});
const fetcher = async (url, init = {}) => {
  const parsed = new URL(url);
  requests.push({ url: parsed, init });
  if (parsed.pathname === "/auth/v1/otp") return new Response(null, { status: 200 });
  if (parsed.pathname === "/auth/v1/token" && parsed.searchParams.get("grant_type") === "pkce") {
    return json({ access_token: TOKEN, refresh_token: "refresh-token-test-only", token_type: "bearer", expires_in: 60, user: USER });
  }
  if (parsed.pathname === "/auth/v1/token" && parsed.searchParams.get("grant_type") === "refresh_token") {
    refreshCalls++;
    await Promise.resolve();
    return json({ access_token: REFRESHED_TOKEN, refresh_token: "rotated-refresh-token-test-only", token_type: "bearer", expires_in: 3600, user: USER });
  }
  if (parsed.pathname === "/bfit/api/account-sync" && init.method === "GET") return json(snapshot);
  if (parsed.pathname === "/bfit/api/account-sync" && init.method === "PUT") {
    if (mode === "conflict") return json({ status: "conflict" }, 409);
    const body = JSON.parse(init.body);
    snapshot = { status: "snapshot", revision: 1, digest: "c".repeat(64), records: body.records };
    return json({ status: "saved", revision: 1, digest: snapshot.digest });
  }
  if (parsed.pathname === "/auth/v1/logout") return new Response(null, { status: 204 });
  throw Error("Unexpected request " + parsed.pathname);
};

const client = createBfitAccountSyncClient({ apiOrigin: ORIGIN, callbackUrl: CALLBACK, fetcher, storage });
assert.equal(requests.length, 0, "construction must not make a request");
assert.equal(client.state.signedIn, false);
const started = await client.startSignIn("owner@example.test");
assert.equal(started.status, "check-email");
const pendingKeys = [...storage.values.keys()];
assert.equal(pendingKeys.length, 1);
const pending = JSON.parse(storage.getItem(pendingKeys[0]));
assert.equal(typeof pending.verifier, "string");
assert.equal(pending.state, pendingKeys[0].slice("bfit.account.pkce.pending.v1:".length));
const otp = requests.find(r => r.url.pathname === "/auth/v1/otp");
assert.equal(JSON.parse(otp.init.body).create_user, false);
assert.equal(JSON.parse(otp.init.body).code_challenge_method, "s256");
const redirect = new URL(otp.url.searchParams.get("redirect_to"));
assert.equal(redirect.origin, ORIGIN);
assert.equal(redirect.searchParams.get("bfit_state"), pending.state);

const history = { replaceState(_state, _title, url) { this.replaced = url; } };
const completed = await client.completeSignIn({ href: CALLBACK + "?code=code-test&bfit_state=" + pending.state }, history);
assert.equal(completed.status, "signed-in");
assert.equal(client.state.user.id, USER.id);
assert.equal(history.replaced, "/bfit/account/callback");
assert.equal(storage.length, 0, "PKCE verifier must be removed after callback");
assert.equal(storage.values.has("access_token"), false);
assert.equal(storage.values.has("refresh_token"), false);

const firstReads = await Promise.all([client.readSnapshot(), client.readSnapshot()]);
assert.equal(firstReads[0].revision, 0);
assert.equal(firstReads[1].revision, 0);
assert.equal(refreshCalls, 1, "concurrent requests must share one rotating refresh-token exchange");
const get = requests.find(r => r.url.pathname === "/bfit/api/account-sync" && r.init.method === "GET");
assert.equal(get.init.headers.authorization, "Bearer " + REFRESHED_TOKEN);
assert.equal(get.init.credentials, "omit");
assert.equal(Object.hasOwn(get.init.headers, "cookie"), false);
assert.ok(requests.filter(r => r.url.pathname === "/bfit/api/account-sync").every(r => r.init.credentials === "omit"));
assert.ok(get.init.headers.apikey);
const records = { "bfit-first-pushup-v1": JSON.stringify({ history: [{ id: "session-1" }] }) };
const saved = await client.saveSnapshot(records, { consent: true, expectedRevision: 0 });
assert.equal(saved.status, "saved");
assert.equal(saved.revision, 1);
assert.equal(JSON.parse(requests.filter(r => r.url.pathname === "/bfit/api/account-sync" && r.init.method === "PUT").at(-1).init.body).consent, true);

mode = "conflict";
const conflict = await client.saveSnapshot(records, { consent: true, expectedRevision: 1 });
assert.equal(conflict.status, "conflict", "revision conflicts must not be retried automatically");
await assert.rejects(() => client.saveSnapshot(records, { consent: false, expectedRevision: 1 }), /Explicit consent/);
await assert.rejects(() => client.saveSnapshot({ "unapproved-key": "{}" }, { consent: true, expectedRevision: 1 }), /Unsupported record/);
const logoutRequestCount = requests.filter(r => r.url.pathname === "/auth/v1/logout").length;
const logout = await client.signOut();
assert.equal(requests.filter(r => r.url.pathname === "/auth/v1/logout").length, logoutRequestCount + 1);
assert.equal(logout.status, "signed-out");
assert.equal(client.state.signedIn, false);
const pendingAgain = await client.startSignIn("owner@example.test");
assert.equal(pendingAgain.status, "check-email");
assert.ok(storage.length > 0);
assert.equal((await client.signOut()).status, "signed-out");
assert.equal(storage.length, 0, "sign-out without an active session must clear pending PKCE flows");
console.log(JSON.stringify({ checks: 28, scope: "mocked auth and HTTP contract only; no live account or data transfer", releaseAdmission: false }));
