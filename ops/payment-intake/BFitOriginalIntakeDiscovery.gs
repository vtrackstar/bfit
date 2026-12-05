// Owner-only discovery before Stripe setup. Input is the disabled four-form
// example. Candidate contains private IDs and belongs only in Script Properties.
function bfitOriginalIntakeCandidate_(input, props, readForm) {
  const draft = JSON.parse(JSON.stringify(input));
  if (draft.mode !== 'sandbox' || draft.applyConfiguration !== false ||
      draft.accessReviewComplete !== false || draft.intakeForms?.length !== 4) {
    throw Error('Use the disabled four-form example');
  }
  const seen = new Set(), products = new Set(), missing = [];
  for (const spec of draft.intakeForms) {
    const keys = Object.keys(spec.routes);
    const key = keys[0];
    if (keys.length !== 1 || !Object.prototype.hasOwnProperty.call(BFIT_HANDOFF_PRODUCT_FIELDS,key) || products.has(key)) {
      throw Error('Unexpected product mapping');
    }
    products.add(key);
    const prefix = 'BFIT_DRAFT_FORM_' + key;
    const id = props.getProperty(prefix);
    const map = JSON.parse(props.getProperty(prefix + '_MAP'));
    if (!id || seen.has(id) || id === draft.screen.formId || map?.product !== key || !map.questionnaire_version || !map.items) {
      throw Error('Review original form mapping for ' + key);
    }
    seen.add(id);
    const form = readForm(id);
    if (form.getId() !== id || form.isPublished() || form.isAcceptingResponses() || form.isPublishingSummary()) {
      throw Error('Review closed form status for ' + key);
    }
    spec.formId = id;
    spec.version = map.questionnaire_version;
    spec.accessReviewed = spec.branchingReviewed = spec.ownerControlledTestForm = false;
    const used = new Set();
    for (const [fields, requirements] of [[spec.fields,BFIT_HANDOFF_INTAKE_FIELDS],
      [spec.routes[key].fields,Object.fromEntries(BFIT_HANDOFF_PRODUCT_FIELDS[key].map(field=>[field,null]))]]) {
      for (const [field,kind] of Object.entries(requirements)) {
        const itemId = map.items[field];
        if (itemId == null) {
          fields[field] = null;
          missing.push(key + '/' + field);
          continue;
        }
        bfitHandoffItem_(form,itemId,kind,used);
        fields[field] = itemId;
      }
    }
  }
  return {draft,missing};
}

function bfitDiscoverOriginalIntakes() {
  const props = PropertiesService.getScriptProperties();
  const input = JSON.parse(props.getProperty('BFIT_HANDOFF_INPUT'));
  if (!input) throw Error('Stage disabled four-form example in BFIT_HANDOFF_INPUT first');
  const {draft,missing} = bfitOriginalIntakeCandidate_(input,props,id=>FormApp.openById(id));
  const value = JSON.stringify(draft);
  if (Utilities.newBlob(value).getBytes().length > 8500) throw Error('Candidate exceeds private property budget');
  props.setProperty('BFIT_HANDOFF_ORIGINAL_INTAKE_CANDIDATE',value);
  console.log(JSON.stringify({status:'candidate only',missing,screenReviewRequired:true}));
}
