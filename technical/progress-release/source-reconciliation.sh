#!/usr/bin/env bash
set -euo pipefail
# Disposable local merge rehearsal. No push, no PR mutation, no provider credentials.
repo=vtrackstar/bfit
main=947f10a9dd113a70e9cbb338e12ce066a929f0df
nutrition=9e0f5160f1c7d8ec52d11ca7a893c9e615f02e1e
importer=aba2e6c9508f3a29e6b9a3cb65e79d9c30b85532
library=06da5254eacea7701d1b8325780926bcc27af8b0
integration="${BFIT_INTEGRATION_HEAD:?}"
[[ "$integration" =~ ^[0-9a-f]{40}$ ]]
test "$(gh api repos/$repo/git/ref/heads/main --jq .object.sha)" = "$main"
for pair in "139:$nutrition" "238:$importer" "243:$library" "246:$integration"; do
 id="${pair%%:*}"; sha="${pair#*:}"
 pr="$(gh api repos/$repo/pulls/$id)"
 test "$(jq -r .head.sha <<<"$pr")" = "$sha"
 test "$(jq -r .base.ref <<<"$pr")" = main
 test "$(jq -r .state <<<"$pr")" = open
 git cat-file -e "$sha^{commit}" 2>/dev/null || git fetch --no-tags origin "$sha"
done
git config user.name "BFIT source reconciliation CI"
git config user.email "bfit-reconciliation@example.invalid"
git switch --detach "$main"
mkdir -p /tmp/bfit-source-review
for pair in "139:$nutrition" "238:$importer" "243:$library" "246:$integration"; do
 id="${pair%%:*}"; sha="${pair#*:}"
 git merge --no-ff --no-edit "$sha" | tee "/tmp/bfit-source-review/pr-$id.log"
done
# Same scope and exact file parity that the protected release workflow requires.
git diff --quiet "$nutrition" HEAD -- technical/nutrition
git diff --quiet "$importer" HEAD -- technical/workout-import
git diff --quiet "$library" HEAD -- exercise-library technical/combined-qualification/prepare-personal-import-host.py
test "$(git rev-parse HEAD:technical/combined-qualification/prepare-personal-import-host.py)" = 05adf5ff5bfb7e131a7f6eeae977a1bf07be58bf
git diff --quiet "$integration" HEAD -- technical/progress technical/mobile-offline technical/combined-qualification/prepare-progress-review-host.py technical/progress-release
for sha in "$nutrition" "$importer" "$library" "$integration"; do git merge-base --is-ancestor "$sha" HEAD; done
test -z "$(git status --porcelain)"
# Ensure exact package source pins and authorization tests are still valid after merging.
node technical/progress-release/protected-release-gate.test.mjs
mkdir -p source-reconciliation-evidence
cp /tmp/bfit-source-review/*.log source-reconciliation-evidence/
# Run the merged-tree verifier on both exact retained artifacts; compare its
# generated production host metadata with the previously qualified layout.
for mode in normal recovery; do
 cp -R "/tmp/bfit-qualified-$mode" qualified-archive
 python3 technical/progress-release/prepare-production-layout.py "$mode"
 cmp local-beta-host/wrangler.jsonc "/tmp/bfit-layout-$mode/wrangler.jsonc"
 cmp local-beta-host/production-layout-review.json "/tmp/bfit-layout-$mode/production-layout-review.json"
 cp local-beta-host/production-layout-review.json "source-reconciliation-evidence/$mode-layout.json"
 rm -rf qualified-archive athlete-first-package local-beta-host
done
git diff --name-status "$main" HEAD > source-reconciliation-evidence/combined-changes.tsv
jq -n --arg main "$main" --arg n "$nutrition" --arg i "$importer" --arg l "$library" --arg p "$integration" --arg tree "$(git rev-parse HEAD^{tree})" '{kind:"source-reconciliation-review-only",base:$main,sourceHeads:{nutrition:$n,importer:$i,library:$l,integration:$p},mergedTree:$tree,sourceParity:true,productionLayoutParity:true,remoteMerge:false,deploy:false,releaseAdmission:false}' | tee source-reconciliation-evidence/report.json
