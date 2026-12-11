# Shared business analytics contract — 2026-12-10
Review-only synthetic candidate; not a deployed tracker connection.
## Metric dictionary
- Eligible members: independently verified active accounts in an explicitly consented analytics cohort; not all customers or website visitors.
- Active training members: eligible members with at least one confirmed completed or partial advanced session or completed current attempt head during the period. This is a deliberately conservative definition; invalid-only competition and partial-only unresolved attempts are not credited by this version.
- Assigned advanced sessions: noncancelled assignments in the period; completed, partial, missed, unresolved are mutually exclusive. Completion rate = completed / assigned, including unresolved; null if denominator zero.
- Native program visits: calendar mapping not yet qualified; not included in advanced totals. All-program totals, program completion, retention, revenue, churn and feature utilization remain unknown until their own validated sources are connected. Do not infer effectiveness from completion.
- Current corrections replace superseded results; no pending offline rows, drafts, recovery, benchmark details or raw prescriptions in aggregate output.
## Privacy and activation
Cohort threshold 10 and suppression of nonzero active/inactive cells below 10 are conservative provisional design choices, not anonymity guarantees. Require fixed cohort and reporting windows, review of differencing and rare activity risks, scoped server-side analytics authorization, verified lifecycle/consent, deletion/withdrawal reconciliation and actual privacy policy review. No member identifiers, recovery values, digest or individual rows leave the trusted aggregation boundary. Never send private health or workout details to third-party business tools. No production export authorized.
## Integration acceptance
1. Locate and verify existing owner business tracker schema and data-source lineage before editing any sheet or database. Do not create a competing tracker or new provider.
2. Establish versioned aggregate-only destination columns, explicit period and coverage, provenance in restricted internal audit, missing/suppressed values as null, never zero.
3. Reconcile exact same period/authorized cohort with authoritative shared account storage, consent and deletion; idempotent period refresh and correction replacement; no double counting. Verify mixed native/advanced taxonomy independently.
4. Validate fixed reporting cohorts and privacy, then authorize export only through existing owner-approved integration. No payment or customer-record mutation.
## Evidence
Recovery interface run 48679048743 green. Business candidate commits dc1b1663b18f95cbb71ffdb048dcc01535bc57e9 and 03744fc451a178fbf9062c3c4e8bd3a2edb4da2e: one actual replay contribution, nine mock members; cohort and denial tests submitted. This is not actual ten-member replay or production evidence. No production tracker was accessed or changed. Coordinate with PR #128 before porting.
