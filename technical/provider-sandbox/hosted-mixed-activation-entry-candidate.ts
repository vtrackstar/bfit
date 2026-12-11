// Candidate only; not deployed. The existing hard-disabled entry stays unchanged.
import {createControlledMixedRuntime} from "./hosted-mixed-activation-candidate.mjs";
const handler=await createControlledMixedRuntime({readEnv:name=>Deno.env.get(name)});
Deno.serve(handler);
