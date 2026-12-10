import {providerAuth} from "./provider-auth-http.mjs";
import {preflight} from "./preflight.mjs";
const publishableKey="sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA";
Deno.serve(preflight({publishableKey,authenticate:providerAuth({publishableKey})}));