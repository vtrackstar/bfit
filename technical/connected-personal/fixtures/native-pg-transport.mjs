// Disposable loopback only. Uses the exact production transport module.
import {createHostedPostgresTransport,HOSTED_LANES} from "../hosted-postgres-transport.mjs";
const passwords={state:"disposable_state_fixture_only",control:"disposable_control_fixture_only",history:"disposable_history_fixture_only",writer:"disposable_writer_fixture_only",receipt:"disposable_receipt_fixture_only"};
export function connectNativeRealFixtureLane(lane){
 if(process.env.BFIT_DISPOSABLE_AUTH_FIXTURE!=="1"||!Object.hasOwn(passwords,lane))throw Error("disposable fixture only");
 const bindings=Object.fromEntries(Object.entries(HOSTED_LANES).map(([k,v])=>[v.binding,{connectionString:"postgresql://"+v.login+":"+passwords[k]+"@127.0.0.1:5432/postgres"}]));
 return createHostedPostgresTransport({enabled:true,bindings})(lane);
}
