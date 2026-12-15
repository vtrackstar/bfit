#!/usr/bin/env bash
set -euo pipefail
python3 -m py_compile technical/combined-qualification/prepare-guest-production-release.py
node --check technical/combined-qualification/check-guest-production-readback.mjs
cp .github/qa-locks/app/package.json .github/qa-locks/app/package-lock.json .
npm ci --ignore-scripts --no-audit --no-fund
npx --no-install playwright install --with-deps chromium
python3 technical/combined-qualification/capture-personal-integration-baseline.py --athlete-first-package-and-shell
rm -rf athlete-first-package
cp -R artifacts/athlete-first-package ./athlete-first-package
python3 technical/combined-qualification/prepare-unified-guest-host.py
python3 technical/combined-qualification/prepare-guest-production-release.py
npx --yes wrangler@4.171.1 deploy --dry-run --config bfit-app-guest-release/wrangler-staging.jsonc --outdir bfit-app-guest-release-dry-run-staging
npx --yes wrangler@4.171.1 deploy --dry-run --config bfit-app-guest-release/wrangler-production.jsonc --outdir bfit-app-guest-release-dry-run-production
node -e 'const r=require("./bfit-app-guest-release/release-ready.json");if(r.candidateSeal!=="b56b7550f1039f3aea59a316911dd964c025f9b72b9f8fd5f8f30501399ea32c"||r.productionConfigPrepared!==true||r.releaseAdmission!==false)process.exit(1);'
