# BFit maintenance candidate

Read-only inventory and advisory deployment/test reviewer, Python 3.10+ and Git. No extra packages, service credentials, production reads or writes. Run from repository root:

    python -m unittest discover -s scripts/maintenance -p 'test_*.py' -v
    python scripts/maintenance/repository_inventory.py --repo . --ref HEAD > /tmp/bfit-inventory.json
    python scripts/maintenance/repository_inventory.py --repo . --ref HEAD^1 > /tmp/bfit-previous.json
    python scripts/maintenance/maintenance_review.py --inventory /tmp/bfit-inventory.json --previous /tmp/bfit-previous.json

Optional --active-paths JSON maps workstream names to changed paths; obtain current pinned branch diffs separately. Reports may contain repository paths/anchors; do not publish reports from a private checkout. Static extraction can produce false positives and miss dynamic dependencies. No release, removal, archive, redirect, or deployment approval is implied. The candidate CI runs fixtures then exact checkout and its first parent, emitting aggregate counts only; it does not deploy or dispatch suggested suites. On a PR checkout the first parent is the merge baseline. This is adapted from the tested local v2 toolkit; the branch version needs its own CI evidence. No new paid infrastructure. Review the draft standard in docs/BFIT-REPOSITORY-MAINTENANCE-DRAFT.md before adoption.

Batch B adds quality_review.py (source-of-truth counts, documentation drift, deterministic gzip sizes, limited workflow hygiene). Run with --repo . --ref HEAD --compare-ref HEAD^1. CI prints public repository path diagnostics and aggregate source metadata, not file contents or provider records. Review static missing links and promoted dependencies before any exclusion proposal; CI success means report execution, not that flagged findings are resolved.
