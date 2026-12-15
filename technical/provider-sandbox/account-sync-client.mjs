// DORMANT MIGRATION CANDIDATE — not the selected customer identity path.
// Do not mount this client in the app or combine it with the server-owned
// customer cookie/session runtime. Auth tokens remain in memory only.
// Only a short-lived PKCE verifier/state is stored for the email-link callback.
// No local IndexedDB reads/writes occur here; callers must use the app's
// approved native authority and obtain separate, explicit transfer consent.
const SUPABASE_URL = "https://plymigufepnnlzgybpuh.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA";
const SYNC_PATH = "/bfit/api/account-sync";
const PENDING_PREFIX = "bfit.account.pkce.pending.v1:";
const MAX_BYTES = 8 * 1024 * 1024;
const encoder = new TextEncoder();

const base64url = bytes => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};
const randomToken = (length = 32) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return base64url(bytes);
};
const sha256 = async value => base64url(new Uint8Array(
  await crypto.subtle.digest("SHA-256", encoder.encode(value))
));
const validAccessToken = value =>
  typeof value === "string" && value.length >= 40 && value.length <= 8192 &&
  /^[A-Za-z0-9_.-]+$/.test(value);
const validUser = user =>
  user && typeof user.id === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(user.id) &&
  user.is_anonymous === false;

function validateRecords(records) {
  if (!records || typeof records !== "object" || Array.isArray(records)) throw Error("Invalid records");
  const entries = Object.entries(records);
  if (entries.length > 100) throw Error("Too many records");
  let bytes = 0;
  for (const [key, value] of entries) {
    const allowed = new Set([
      "bfit-first-pushup-v1", "bfit-first-pullup-v1", "bfit-first-pistol-squat-v1",
      "bfit-first-5k-dev-v1", "bfit-first-5k-attempt-v1", "bfit-training-history-v1",
      "bfit-nutrition-v1", "bfit-workout-tracker-v1", "bfit-coach-team-v1",
      "bfit-glutes-v1", "bfit-mobility-draft-v1", "bfit.conditioning.public.v1",
      "bfit-50plus-v1", "bfit-weekend-warrior-v1"
    ]).has(key);
    const family = /^bfit-(?:safety|workout|paid-attempt)-v1:[a-z0-9:_-]{1,200}$/i.test(key) ||
      /^bfit-nutrition-v1:device-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key);
    if ((!allowed && !family) || typeof value !== "string") throw Error("Unsupported record");
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw Error("Invalid record");
    bytes += encoder.encode(key).length + encoder.encode(value).length;
    if (bytes > MAX_BYTES) throw Error("Snapshot too large");
  }
  return records;
}

export function createBfitAccountSyncClient({
  apiOrigin = "https://bfit-app.trainwithbfit.workers.dev",
  callbackUrl,
  fetcher = globalThis.fetch,
  storage = globalThis.localStorage
} = {}) {
  if (typeof apiOrigin !== "string" || !apiOrigin.startsWith("https://") ||
      typeof callbackUrl !== "string" || typeof fetcher !== "function" || !storage) {
    throw Error("Account transport configuration required");
  }
  const api = new URL(apiOrigin);
  const callback = new URL(callbackUrl);
  if (api.origin !== callback.origin || callback.username || callback.password ||
      callback.hash || callback.search) throw Error("Callback must be a clean same-origin URL");

  let accessToken = null;
  let refreshToken = null;
  let expiresAt = 0;
  let user = null;
  let busy = false;
  let refreshPromise = null;

  const authHeaders = () => ({
    apikey: PUBLISHABLE_KEY,
    authorization: "Bearer " + accessToken,
    accept: "application/json"
  });
  const clearSession = () => {
    accessToken = null;
    refreshToken = null;
    expiresAt = 0;
    user = null;
  };
  const clearPending = () => {
    try {
      for (let i = storage.length - 1; i >= 0; i--) {
        const key = storage.key(i);
        if (key?.startsWith(PENDING_PREFIX)) storage.removeItem(key);
      }
    } catch {}
  };
  async function readJson(response, max = 65536) {
    const text = await response.text();
    if (encoder.encode(text).length > max) throw Error("Response too large");
    return JSON.parse(text);
  }
  async function refreshIfNeeded() {
    if (!accessToken || !validAccessToken(accessToken)) throw Error("Sign in required");
    if (expiresAt > Date.now() + 60000) return;
    if (refreshPromise) return refreshPromise;
    refreshPromise = (async () => {
      if (!refreshToken) { clearSession(); throw Error("Session expired"); }
      const response = await fetcher(SUPABASE_URL + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { apikey: PUBLISHABLE_KEY, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: "no-store", credentials: "omit", redirect: "error",
        referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) { clearSession(); throw Error("Session expired"); }
      const data = await readJson(response);
      if (!validAccessToken(data.access_token) || typeof data.refresh_token !== "string" ||
          !validUser(data.user) || data.token_type?.toLowerCase() !== "bearer") {
        clearSession(); throw Error("Invalid session response");
      }
      accessToken = data.access_token;
      refreshToken = data.refresh_token;
      expiresAt = Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000;
      user = data.user;
    })();
    try { await refreshPromise; }
    finally { refreshPromise = null; }
  }

  return Object.freeze({
    get state() {
      return Object.freeze({ signedIn: !!accessToken, user: user ? { id: user.id, email: user.email ?? null } : null });
    },

    async startSignIn(email, { createAccount = false } = {}) {
      if (busy) return { status: "busy" };
      if (typeof email !== "string" || email.length > 254 || !/^\S+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return { status: "invalid-email" };
      }
      busy = true;
      let state = null;
      try {
        const verifier = randomToken(32);
        state = randomToken(24);
        const challenge = await sha256(verifier);
        const redirect = new URL(callback.href);
        redirect.searchParams.set("bfit_state", state);
        storage.setItem(PENDING_PREFIX + state, JSON.stringify({
          verifier, state, callback: callback.href, createdAt: Date.now()
        }));
        const url = new URL(SUPABASE_URL + "/auth/v1/otp");
        url.searchParams.set("redirect_to", redirect.href);
        const response = await fetcher(url.href, {
          method: "POST",
          headers: { apikey: PUBLISHABLE_KEY, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({
            email, create_user: createAccount === true,
            code_challenge: challenge, code_challenge_method: "s256"
          }),
          cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) {
          storage.removeItem(PENDING_PREFIX + state);
          return { status: "could-not-send" };
        }
        if (response.body) await response.body.cancel();
        return { status: "check-email" };
      } catch {
        try { if (state) storage.removeItem(PENDING_PREFIX + state); } catch {}
        return { status: "could-not-send" };
      } finally { busy = false; }
    },

    async completeSignIn(location = globalThis.location, history = globalThis.history) {
      if (busy) return { status: "busy" };
      busy = true;
      let callbackState = null;
      try {
        const current = new URL(location.href);
        const code = current.searchParams.get("code");
        const state = current.searchParams.get("bfit_state");
        callbackState = state;
        if (!code || !/^[A-Za-z0-9_-]{32}$/.test(state ?? "") || code.length > 512 || current.origin !== callback.origin || current.pathname !== callback.pathname) {
          return { status: "no-callback" };
        }
        const pendingRaw = storage.getItem(PENDING_PREFIX + state);
        if (!pendingRaw) return { status: "callback-expired" };
        const pending = JSON.parse(pendingRaw);
        if (pending.callback !== callback.href || pending.state !== state ||
            typeof pending.verifier !== "string" || Date.now() - pending.createdAt > 10 * 60 * 1000) {
          storage.removeItem(PENDING_PREFIX + state);
          return { status: "callback-expired" };
        }
        const clean = new URL(current.href);
        clean.searchParams.delete("code");
        clean.searchParams.delete("bfit_state");
        history.replaceState(null, "", clean.pathname + clean.search + clean.hash);
        const response = await fetcher(SUPABASE_URL + "/auth/v1/token?grant_type=pkce", {
          method: "POST",
          headers: { apikey: PUBLISHABLE_KEY, "content-type": "application/json", accept: "application/json" },
          body: JSON.stringify({ auth_code: code, code_verifier: pending.verifier }),
          cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)
        });
        storage.removeItem(PENDING_PREFIX + state);
        if (!response.ok) return { status: "sign-in-failed" };
        const data = await readJson(response);
        if (!validAccessToken(data.access_token) || typeof data.refresh_token !== "string" ||
            !validUser(data.user) || data.token_type?.toLowerCase() !== "bearer") {
          return { status: "sign-in-failed" };
        }
        accessToken = data.access_token;
        refreshToken = data.refresh_token;
        expiresAt = Date.now() + Math.max(60, Number(data.expires_in) || 3600) * 1000;
        user = data.user;
        return { status: "signed-in", user: { id: user.id, email: user.email ?? null } };
      } catch {
        try { if (callbackState) storage.removeItem(PENDING_PREFIX + callbackState); } catch {}
        clearSession();
        return { status: "sign-in-failed" };
      } finally { busy = false; }
    },

    async readSnapshot() {
      await refreshIfNeeded();
      const response = await fetcher(api.origin + SYNC_PATH, {
        method: "GET", headers: authHeaders(), cache: "no-store",
        credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)
      });
      if (response.status === 401) clearSession();
      if (!response.ok) throw Error(response.status === 409 ? "Snapshot conflict" : "Snapshot read failed");
      const snapshot = await readJson(response, MAX_BYTES + 65536);
      if (snapshot?.status !== "snapshot" || !Number.isSafeInteger(snapshot.revision) ||
          snapshot.revision < 0 || typeof snapshot.digest !== "string" ||
          !/^[a-f0-9]{64}$/.test(snapshot.digest)) throw Error("Invalid snapshot response");
      validateRecords(snapshot.records);
      return snapshot;
    },

    async saveSnapshot(records, { consent = false, expectedRevision } = {}) {
      if (consent !== true || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
        throw Error("Explicit consent and current revision required");
      }
      validateRecords(records);
      await refreshIfNeeded();
      const response = await fetcher(api.origin + SYNC_PATH, {
        method: "PUT",
        headers: { ...authHeaders(), "content-type": "application/json" },
        body: JSON.stringify({ consent: true, expectedRevision, records }),
        cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)
      });
      if (response.status === 401) clearSession();
      if (response.status === 409) return { status: "conflict" };
      if (!response.ok) throw Error("Snapshot save failed");
      const result = await readJson(response);
      if (!["saved", "unchanged"].includes(result?.status) ||
          !Number.isSafeInteger(result.revision) || typeof result.digest !== "string") {
        throw Error("Invalid save receipt");
      }
      return result;
    },

    async signOut() {
      if (!accessToken) { clearPending(); return { status: "signed-out" }; }
      let confirmed = false;
      try {
        await refreshIfNeeded();
        const response = await fetcher(SUPABASE_URL + "/auth/v1/logout?scope=local", {
          method: "POST", headers: authHeaders(), cache: "no-store",
          credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)
        });
        confirmed = response.status === 204 || response.status === 200;
        if (response.body) await response.body.cancel();
      } catch {}
      clearSession();
      clearPending();
      return { status: confirmed ? "signed-out" : "logout-unconfirmed" };
    },

    clear() {
      clearSession();
      clearPending();
    }
  });
}
