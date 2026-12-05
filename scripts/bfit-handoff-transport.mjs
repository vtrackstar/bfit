// Exact projection of the existing canonical catalog for the unchanged Apps Script bridge.
// Do not use this smaller transport artifact as a second canonical catalog.
export function compactHandoffCatalog(catalog){
 if(!catalog||!Array.isArray(catalog.groups))throw Error('Expected canonical program catalog');
 return {version:catalog.version,currency:catalog.currency,state:catalog.state,groups:catalog.groups.map(g=>({slug:g.slug,weeks:g.weeks,priceCents:g.priceCents,items:g.items.map(p=>({id:p.id,name:p.name,state:p.state,serviceId:p.serviceId??null}))}))};
}
// Optional four-existing-forms topology. Never creates forms; all private IDs and flags remain placeholders.
export function fourFormExample(input){
 if(input.intakeForms.length!==1)throw Error('Expected canonical one-form example');
 const source=input.intakeForms[0],keys=Object.keys(source.routes);
 if(keys.length!==4)throw Error('Expected four closed launch candidates');
 return {...input,intakeForms:keys.map(k=>{
  const route=source.routes[k];
  // Retain semantic IDs and exact approved route labels; owners use saved actual item IDs or reviewed discovery titles.
  // Strip repetitive suggested titles from this variant to leave room in the Script Property.
  const {discoveryTitles:omit,sectionId:unused,...singleRoute}=route;
  const {discoveryTitles:omitCommon,...common}=source;
  return {...common,formId:'REPLACE_PRIVATE_'+k.toUpperCase()+'_INTAKE_FORM_ID',fields:{...source.fields},routes:{[k]:{...singleRoute,sectionId:null}}};
 })};
}
