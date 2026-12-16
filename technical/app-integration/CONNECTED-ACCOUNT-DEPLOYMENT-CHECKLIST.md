# Connected account deployment — staged checklist
No live deployment authorization. Separate local-public and optional-account release scopes.
## Owner/provider configuration
- Select approved provider and region; confirm applicable fitness-data processing terms and privacy obligations. Supabase provisional, Neon alternative. No automatic billing or paid upgrade.
- Create isolated sandbox, never populate with real customer records; identify project and approved HTTPS origin. Configure OAuth redirect allowlist, recovery and alternative access path; prove revocation, expired credential and hostile cross-account tests.
- Store service credentials only in private host secret manager; browser receives no privileged keys. Record configuration fingerprint from reviewed nonsecret settings, never hash or publish secrets. Restrict CORS/CSRF/cookies and disable raw body logging.
## Migration and recovery
- Apply candidate SQL in rollback-only local rehearsal, then authorized sandbox only. Verify migration order, role grants, RLS, trusted backend credentials, exact native record validation and limits. Do not reuse synthetic fixture identities or expose diagnostic HTTP endpoints.
- Separate independent encrypted backups and deletion evidence; keep keys apart, verify recovery from a previous backup against current erasure ledger, reconcile revoked sessions and deleted records before admitting traffic. Existing same-provider Git refs do not satisfy this requirement.
- For local cutover pin current main, compare native engine hashes, reconcile original local authority and legacy writers; preserve data and safety history. Incompatible rollback is read-only maintenance, not old writer reactivation.
## Capacity and cost
- Use verified current provider quotas and measured usage/forecast. Proposed warning 70%, cloud-write hold 85% (not provider limits or measured capacity); measure storage, egress, active users and compute where applicable. Unverified or stale evidence blocks new cloud writes, not guest training. Maintain read/export/operational recovery separately. No automatic upgrade.
- Do not claim production capacity from isolated benchmark. Monitor p95 latency, errors, queue depth, duplicate/conflict rates, backup age, deletion-review backlog and quota headroom without raw training payload or identifiers in public logs.
## Release evidence
Use connected-release-gates.mjs to bind each gate to exact candidate commit, artifact hash, configuration fingerprint and provider sandbox environment. All fourteen gates mandatory for connected account owner review; no automatic publication. Public/local scope uses existing local release boundary. Real provider, independent backup, actual devices and owner approval remain outstanding.
