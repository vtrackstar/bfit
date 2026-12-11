// Separate QA-only runtime-import canary, not the workout endpoint.
// With no short-lived namespace config, every request fails closed.
import {createNonSigningCanary} from "./hosted-mixed-nonsigning-canary.mjs";
Deno.serve(createNonSigningCanary({readEnv:name=>Deno.env.get(name)}));
