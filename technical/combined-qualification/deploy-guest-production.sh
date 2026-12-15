#!/usr/bin/env bash
set -euo pipefail
node -e 'const r=require("./bfit-app-guest-release/release-ready.json"),m=require("./bfit-app-guest-release/release-manifest.json");if(r.candidateSeal!=="ed4ecff54ca67b7679ca717d2855db451b96cb601e636861647ea76d949a3c42"||r.productionConfigPrepared!==true||r.releaseAdmission!==false||m.accountSync!==false||m.cloudSync!==false||m.restore!==false||m.apiDenied!==true||m.files!==176||m.offlineAssets!==121)process.exit(1);'
node technical/combined-qualification/check-guest-staging-access.mjs
npx --yes wrangler@4.171.1 deploy --config bfit-app-guest-release/wrangler-production.jsonc --message "BFit guest beta release ed4ecff5"
node technical/combined-qualification/check-guest-production-readback.mjs https://bfit-app.trainwithbfit.workers.dev
