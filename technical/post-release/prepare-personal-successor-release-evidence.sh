#!/usr/bin/env bash
# Read-only evidence authentication and exact layout staging.
set -euo pipefail
test ! -e evidence && test ! -e layout-review
mkdir evidence
gh api repos/vtrackstar/bfit/actions/runs/51270559745 > evidence/run.json
gh api repos/vtrackstar/bfit/actions/runs/51270559745/jobs > evidence/jobs.json
for id in 17636037339 17636281818 17636127456; do
  gh api "repos/vtrackstar/bfit/actions/artifacts/$id" > "evidence/$id.json"
  gh api "repos/vtrackstar/bfit/actions/artifacts/$id/zip" > "evidence/$id.zip"
done
gh api repos/vtrackstar/bfit/actions/runs/51282953376 > evidence/layout-run.json
gh api repos/vtrackstar/bfit/actions/runs/51282953376/jobs > evidence/layout-jobs.json
gh api repos/vtrackstar/bfit/actions/artifacts/17640383415 > evidence/layout-artifact.json
gh api repos/vtrackstar/bfit/actions/artifacts/17640383415/zip > evidence/layout-artifact.zip
python -I technical/post-release/prepare-personal-successor-layout-review.py evidence layout-review
python -I technical/post-release/prepare-personal-successor-host-review.py layout-review
python -I technical/post-release/verify-personal-successor-host-evidence.py evidence layout-review
