// Staged deployment entry: no public browser CORS, writes or signing authority.
import {providerAuth} from "./provider-auth-http.mjs";
import {preflight} from "./preflight.mjs";
import {reviewNativeRows} from "./native/review.mjs";
const publishableKey="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA";
Deno.serve(preflight({publishableKey,authenticate:providerAuth({publishableKey}),reviewNative:reviewNativeRows}));
