// Offline binding between public setup, reviewed migration inventory and sandbox evidence.
// No network calls, database operations, secret input or deployment authority.
import {reviewSandboxSetup} from "./sandbox-setup-review.mjs";
import {inventoryProviderSandbox} from "./sandbox-migration-inventory.mjs";
const exact=(o,keys)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const sha=(v,n)=>typeof v==="string"&&v.length===n&&/^[a-f0-9]+$/.test(v);
export function reviewSandboxDeployment(config,evidence){
 const deny=reason=>({status:"blocked",reason,deploy:false,productionEnabled:false});
 try{
 const setup=reviewSandboxSetup(config),inventory=inventoryProviderSandbox();
 if(setup.status!=="configuration-review-ready")return deny("Setup review required");
 if(!exact(evidence,["projectRef","configurationDigest","inventoryDigest","commit","environment","dryRun","remoteInventoryVerified","backupVerified","ownerReviewed"])||evidence.projectRef!==config.projectRef||evidence.configurationDigest!==setup.fingerprint||evidence.inventoryDigest!==inventory.digest||!sha(evidence.commit,40)||evidence.environment!=="provider-sandbox")return deny("Target or evidence mismatch");
 if(evidence.dryRun!=="passed"||evidence.remoteInventoryVerified!==true||evidence.backupVerified!==true||evidence.ownerReviewed!==true)return deny("Required independent evidence missing");
 return {status:"ready-for-manual-sandbox-review",deploy:false,productionEnabled:false,providerOwnershipVerified:false};
 }catch{return deny("Review unavailable");}
}
