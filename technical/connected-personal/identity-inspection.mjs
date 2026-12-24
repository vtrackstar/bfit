// BFIT connected identity S1: isolated server-only adapter; no guest imports, writes or deployment.
export async function inspectConnectedIdentity(token, { isolatedEnabled = false, issuer, verifyProvider, inspectSession, admissionMode="restricted-trial", expectedBinding, now = () => Math.floor(Date.now()/1000) } = {}) {
  // Server-only read-only candidate. Nothing returned authorizes a write, upload, or release.
  const deny = () => ({status:"identity-review-required",uploadAuthorized:false,releaseAdmission:false});
  const uuid = v => typeof v === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
  const integer = v => Number.isSafeInteger(v) && v>=0;
  if (isolatedEnabled !== true || typeof verifyProvider !== "function" || typeof inspectSession !== "function" ||
      typeof issuer !== "string" || !/^https:\/\/[a-z0-9]+\.supabase\.co\/auth\/v1$/.test(issuer) ||
      typeof token !== "string" || token.length>8192 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return deny();
  try {
    // One provider verification protocol, selected from the existing private REST runtime.
    const proof = await verifyProvider(token);
    const c = proof?.claims;
    const t = now();
    if (!c || !integer(t) || c.iss !== issuer || c.aud !== "authenticated" ||
        c.role !== "authenticated" || c.is_anonymous !== false || !uuid(c.sub) || !uuid(c.session_id) ||
        !integer(c.iat) || !integer(c.exp) || c.iat > t || t-c.iat > 300 ||
        c.exp <= t || c.exp-c.iat > 3600) return deny();
    // Verification is insufficient for revocation: check current account and session in DB.
    const user = proof?.user;
    if (user?.id !== c.sub || user.role !== "authenticated" ||
        user.is_anonymous !== false || typeof user.email_confirmed_at !== "string" ||
        !Number.isFinite(Date.parse(user.email_confirmed_at)) ||
        Date.parse(user.email_confirmed_at)>=(t+1)*1000) return deny();
    if (Object.hasOwn(c,"nbf")) return deny();
    if (expectedBinding !== undefined && (expectedBinding?.subject !== c.sub ||
        expectedBinding?.session !== c.session_id || expectedBinding?.issuedAt !== c.iat ||
        expectedBinding?.expiresAt !== c.exp)) return deny();
    const s = await inspectSession({subject:c.sub,sessionId:c.session_id},Object.freeze(Object.fromEntries(["sub","session_id","iss","aud","role","is_anonymous","iat","exp"].map(k=>[k,c[k]]))));
    const after = now();
    if (!integer(after) || after<t || after>=c.exp || after-c.iat>300 ||
        s?.subject !== c.sub || s?.sessionId !== c.session_id || s?.active !== true ||
        !(admissionMode==="restricted-trial"?s?.restrictedTrial===true:admissionMode==="public"&&s?.publicAdmission===true&&s?.restrictedTrial===false) || !uuid(s?.accountId) || !integer(s?.identityRevision) || s.identityRevision < 1 || s.accountId === c.sub ||
        (expectedBinding !== undefined && expectedBinding.account !== s.accountId) ||
        !["active","paused"].includes(s?.lifecycle)) return deny();
    return {status:"identity-inspected",accountId:s.accountId,identityRevision:s.identityRevision,
      lifecycle:s.lifecycle,uploadAuthorized:false,releaseAdmission:false};
  } catch { return deny(); }
}
