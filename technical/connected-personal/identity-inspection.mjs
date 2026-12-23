// BFIT connected identity S1: isolated server-only adapter; no guest imports, writes or deployment.
export async function inspectConnectedIdentity(token, { isolatedEnabled = false, issuer, createAuthClient, inspectSession, now = () => Math.floor(Date.now()/1000) } = {}) {
  // Server-only read-only candidate. Nothing returned authorizes a write, upload, or release.
  const deny = () => ({status:"identity-review-required",uploadAuthorized:false,releaseAdmission:false});
  const uuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const integer = v => Number.isSafeInteger(v) && v>=0;
  if (isolatedEnabled !== true || typeof createAuthClient !== "function" || typeof inspectSession !== "function" ||
      typeof issuer !== "string" || !/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer) ||
      typeof token !== "string" || token.length>8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return deny();
  try {
    // Request-scoped maintained provider SDK. Factory must not persist/refresh sessions or cache users.
    const auth = createAuthClient();
    const result = await auth.getClaims(token);
    const c = result?.data?.claims;
    const t = now();
    if (result?.error || !c || !integer(t) || c.iss !== issuer || c.aud !== "authenticated" ||
        c.role !== "authenticated" || c.is_anonymous !== false || !uuid(c.sub) || !uuid(c.session_id) ||
        !integer(c.iat) || !integer(c.exp) || c.iat > t || t-c.iat > 300 ||
        c.exp <= t || c.exp-c.iat > 3600) return deny();
    // getClaims alone cannot prove the session is still active. Require current provider user plus DB fence.
    const current = await auth.getUser(token);
    const user = current?.data?.user;
    if (current?.error || user?.id !== c.sub || user.role !== "authenticated" ||
        user.is_anonymous !== false || typeof user.email_confirmed_at !== "string" ||
        !Number.isFinite(Date.parse(user.email_confirmed_at)) ||
        Date.parse(user.email_confirmed_at)>t*1000) return deny();
    const s = await inspectSession({subject:c.sub,sessionId:c.session_id});
    const after = now();
    if (!integer(after) || after<t || after>=c.exp || after-c.iat>300 ||
        s?.subject !== c.sub || s?.sessionId !== c.session_id || s?.active !== true ||
        s?.restrictedTrial !== true || !uuid(s?.accountId) || !integer(s?.identityRevision) ||
        !["active","paused"].includes(s?.lifecycle)) return deny();
    return {status:"identity-inspected",accountId:s.accountId,identityRevision:s.identityRevision,
      lifecycle:s.lifecycle,uploadAuthorized:false,releaseAdmission:false};
  } catch { return deny(); }
}
