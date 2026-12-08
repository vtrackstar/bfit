// Generate shared synthetic policy vectors using actual JS authorization reference.
import {authorizeFixture} from "../app-integration/private-boundary.fixture.mjs";
import {writeFileSync} from "node:fs";
const base={tenant:"fixture-tenant",owner:"fixture-owner",publicOrigin:false,privateCache:false,revisionMatched:true,consent:true,recipientMatched:true,selectionReviewed:true,evidenceMatched:true,safetyClear:true,humanApproved:true,deliveryState:"not-sent",claimVerified:true};
const client={verified:true,fresh:true,online:true,actor:base.owner,tenant:base.tenant,role:"client",assignedClients:[],service:"active",termsMatched:true,paymentVerified:true,contentRight:"verified"};
const coach={...client,actor:"fixture-coach",role:"coach",assignedClients:[base.owner]};
const routes={"own-log":"read-own-log","own-export":"export-own-log","plan":"read-plan","check-in":"submit-checkin","review":"coach-review","delivery":"deliver-review"};
const variants=[{}, {request:{publicOrigin:true}}, {request:{privateCache:true}}, {request:{owner:"fixture-other"}}, {request:{tenant:"fixture-other"}}, {authority:{verified:false}}, {authority:{fresh:false}}, {authority:{service:"ended"}}, {authority:{paymentVerified:false}}, {authority:{termsMatched:false}}, {authority:{contentRight:"unknown"}}, {authority:{assignedClients:[]}}, {request:{consent:false}}, {request:{recipientMatched:false}}, {request:{selectionReviewed:false}}, {request:{humanApproved:false}}, {request:{evidenceMatched:false}}, {request:{safetyClear:false}}, {request:{deliveryState:"uncertain"}}, {request:{claimVerified:false}}];
const rows=[];
for(const [route,action] of Object.entries(routes))for(const a of [client,coach])for(const [i,v] of variants.entries()){
 const request={...base,action,...v.request},authority={...a,...v.authority};
 rows.push({name:route+"/"+a.role+"/"+i,route,request,authority,allow:authorizeFixture(request,authority).allow});
}
if(rows.length!==240)throw Error("coverage");
writeFileSync(process.argv[2],JSON.stringify(rows));
