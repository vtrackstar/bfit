// Staged bundle only. Intentionally impossible to activate via environment
// variables; reviewed hosted migration and QA authorization must precede a
// separately reviewed activation entry. No credentials loaded or logged.
import {createMixedHttp} from "./hosted-mixed-http-candidate.mjs";
Deno.serve(createMixedHttp({enabled:false}));
