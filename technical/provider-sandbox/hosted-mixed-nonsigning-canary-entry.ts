// Separate QA-only runtime-import canary, not the workout endpoint.
// With no short-lived namespace config, every request fails closed.
import {createNonSigningCanary} from "./hosted-mixed-nonsigning-canary.mjs";
// Project publishable key is public; no secret values are embedded.
Deno.serve(createNonSigningCanary({readEnv:name=>name==="BFIT_MIXED_TRANSPORT_PUBLIC_KEY"?"sb_publishable_Yxmfhv1caCkF68bmulXYEA_jkvaxCuA":Deno.env.get(name)}));
