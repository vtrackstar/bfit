// Shared ownership key and fail-closed envelope header for legacy fixture adapters.
export const complexKey=scopeKey=>'complex-offline:'+scopeKey;
export function complexOwns(value){
 if(value==null)return false;
 if(value.format!==1||!Number.isSafeInteger(value.revision)||value.revision<0||!Object.hasOwn(value,'package')||!(value.package===null||typeof value.package==='object'&&!Array.isArray(value.package)))throw Error('Unknown complex workspace envelope');
 return value.package!==null;
}
