#!/usr/bin/env bash
set -euo pipefail
python3 -m py_compile technical/combined-qualification/prepare-guest-production-release.py
node --check technical/combined-qualification/check-guest-production-readback.mjs
python3 technical/combined-qualification/capture-personal-integration-baseline.py --athlete-first-package-build-only
rm -rf athlete-first-package
cp -R artifacts/athlete-first-package ./athlete-first-package
python3 technical/combined-qualification/prepare-unified-guest-host.py
python3 technical/combined-qualification/prepare-guest-production-release.py
npx --yes wrangler@4.171.1 deploy --dry-run --config bfit-app-guest-release/wrangler-staging.jsonc --outdir bfit-app-guest-release-dry-run-staging
npx --yes wrangler@4.171.1 deploy --dry-run --config bfit-app-guest-release/wrangler-production.jsonc --outdir bfit-app-guest-release-dry-run-production
node -e 'const r=require("./bfit-app-guest-release/release-ready.json");if(r.candidateSeal!=="ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42"||r.productionConfigPrepared!==true||r.releaseAdmission!==false)process.exit(1);'
