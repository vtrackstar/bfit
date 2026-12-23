# BFIT standard release authorization process

Established December 23, 2026. Applies to Personal, and future Plus, Coach and Team releases when their own release policies and evidence exist. This is a reusable coordination process, not a new deployment mechanism. Existing protected GitHub workflows and authenticated environment approvals remain authoritative.

## One handoff, not repeated approvals

The assistant/maintainer prepares and maintains one release request for an exact candidate. Development, testing, documentation, evidence authentication and non-production qualification do not require repeated owner messages. Stop and ask for an owner decision on a material scope change, spending, new data or account exposure, or a production release. Never infer production approval from "continue", "lock in", a prior release, or approval of a PR.

| Stage | Responsibility | Exit requirement |
|---|---|---|
| Build and consolidate | Assistant/maintainer | Reviewed source and frozen release scope |
| Qualify | Assistant/maintainer | Required checks, independent artifact integrity, recovery and security evidence |
| Prepare admission | Authorized maintainer | Existing protected workflow supports exact release and current baseline; production-shaped layout qualified without publishing |
| Prepare user-facing release | Assistant/maintainer | Staged accurate copy, instructions, changelog and support checklist |
| Present one release request | Assistant/maintainer | Exact candidate, risks, cost, device decision, and direct link to the actual supported approval step |
| Authorize and publish | Authenticated owner and protected GitHub workflow | Required owner dispatch and environment review; no alternative path |
| Verify and announce | Assistant/maintainer | Actual deployed version, HTTPS asset and security verification, record protection, provider configuration and monitoring; then publish release notes |

## Standard request template

Copy the following into a single message only when all prerequisites are verified. Otherwise label it HOLD and state the smallest remaining action, not an approval request.

- Request ID and release/product name; normal or recovery.
- Exact main revision, qualified source revision, candidate inventory seal and offline cohort.
- Current live version and seal; expected change and no unexpected routing/binding/monitoring changes.
- Required workflow results, independent retained evidence, layout qualification, recovery eligibility and earliest expiration. Distinguish real devices from simulated browsers.
- User-facing scope and exclusions; data retention and account boundaries; incremental cost.
- Device status and separately recorded decision, if the existing policy allows deferred closed-beta checks.
- Existing protected workflow link; when a deployment run actually exists, link to that specific run and its genuine environment review. Do not fabricate a run.
- Proposed owner decision: approve this exact release for the existing protected process, or hold.

The owner can express intent in chat, e.g. “I approve the release described in request [ID], subject to its listed safeguards.” Record the decision as intent only. It is not a GitHub credential, environment approval, workflow dispatch, or reusable token. The current connector does not provide a supported protected dispatch/approval action. Owner performs the required authenticated steps in GitHub. If dispatch and environment review are distinct, be transparent that both are required; do not promise a literal single click. If in the future a supported authenticated action becomes available, use it only within its permission model and with the owner’s explicit release-specific authorization. Never weaken owner identity checks, reviewers, environment rules, evidence, source parity or production controls.

## Invalidation and recovery

If exact candidate, main revision, provider baseline, scope, approved cost, required evidence, device decision or material risk changes, the release request is stale. Requalify affected areas and obtain a new applicable decision. Expired evidence blocks release. A recovery release is a new explicit request with its own exact package and compatibility evidence; never silently downgrade or auto-rollback records. If publish or verification fails, preserve evidence and current data, report actual provider state, and use the existing authorized incident/recovery process. No live success claim before independent readback.

## Handoff completion

Maintain a current release request in this directory. Keep historical requests for audit. Update the existing app-guide publication process only after verified production readback. Use the existing generator and tested landing page, not a parallel publication route. No additional paid infrastructure by default.

Current request: [Personal refinement — December 23](PERSONAL-RELEASE-REQUEST-2026-12-23.md).
