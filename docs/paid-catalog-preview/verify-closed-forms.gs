/** Append to the ORIGINAL BFit Apps Script project, alongside the latest
 * stage-customer-copy.gs. No form creation, publication, submissions, emails,
 * payment links, or changes to form sharing. Logs product/status only.
 */
function prepareAndVerifyBFitForms() {
  prepareBFitCustomerForms(); // Existing closed-form updater; its preflight applies.
  verifyBFitClosedForms();
}

/** Read-only verification; can be run separately after staging. */
function verifyBFitClosedForms() {
  const props = PropertiesService.getScriptProperties();
  const products = [
    ['mobility', 'Build Your Mobility', 4, 39.99],
    ['conditioning', 'Build Your Conditioning', 4, 39.99],
    ['weekend_warrior', 'Weekend Warrior', 4, 39.99],
    ['glutes', 'Build Your Glutes', 4, 39.99]
  ];
  const reports = [], seenIds = new Set();
  for (const [key, name, weeks, price] of products) {
    let passed = 0;
    const failures = [];
    function check(ok, description) {
      if (ok) passed++;
      else failures.push(description);
    }
    try {
      const prop = 'BFIT_DRAFT_FORM_' + key;
      const id = props.getProperty(prop), raw = props.getProperty(prop + '_MAP');
      if (!id || !raw) throw Error('Original saved form or item map missing.');
      check(!seenIds.has(id), 'Unique form ID'); seenIds.add(id);
      const map = JSON.parse(raw);
      check(map.product === key, 'Product mapping');
      check(map.questionnaire_version === 'closed-customer-v0.3', 'Current staged questionnaire version');
      const form = FormApp.openById(id);
      check(!form.isPublished(), 'Form remains unpublished');
      check(!form.isAcceptingResponses(), 'Form remains closed');
      check(form.getResponses().length === 0, 'No responses recorded');
      check(!form.collectsEmail(), 'Automatic email collection disabled');
      check(!form.isPublishingSummary(), 'Public response summary disabled');
      check(!form.hasRespondAgainLink(), 'Respond-again link disabled');
      const description = form.getDescription();
      check(form.getTitle() === name + ' — Requests closed', 'Correct closed product title');
      check(description.includes(weeks + ' weeks') && description.includes('$' + price + ' USD'), 'Correct duration and price');
      check(description.includes('United States aged 18 and older'), 'US/adult eligibility stated');
      check(description.includes('emergency symptoms') && description.includes('emergency help'), 'Urgent guidance before questions');
      check(description.includes('privacy notice') || description.includes('Privacy notice'), 'Privacy notice present');
      check(Boolean(map.privacy_version && map.terms_version), 'Versioned privacy and terms');
      check(map.preview_only === true || map.preview_only === false, 'Preview/final status recorded');
      const items = form.getItems();
      const byId = new Map(items.map(item => [String(item.getId()), item]));
      const fields = Object.keys(map.items || {});
      check(new Set(fields.map(field => String(map.items[field]))).size === fields.length, 'Unique mapped item IDs');
      for (const field of fields) check(byId.has(String(map.items[field])), 'Mapped field exists: ' + field);
      function item(field) {
        const found = byId.get(String(map.items[field]));
        if (!found) throw Error('Missing field: ' + field);
        return found;
      }
      function page(title) {
        const matches = items.filter(i => i.getType() === FormApp.ItemType.PAGE_BREAK && i.getTitle() === title);
        if (matches.length !== 1) throw Error('Missing or duplicate section: ' + title);
        return matches[0].asPageBreakItem();
      }
      function route(field, destinations) {
        const gate = item(field).asMultipleChoiceItem();
        check(gate.isRequired(), 'Required gate: ' + field);
        const choices = gate.getChoices();
        check(choices.length === Object.keys(destinations).length, 'Choice count: ' + field);
        for (const [label, destination] of Object.entries(destinations)) {
          const choice = choices.find(c => c.getValue() === label);
          const target = choice && choice.getPageNavigationType() === FormApp.PageNavigationType.GO_TO_PAGE ? choice.getGotoPage() : null;
          check(Boolean(target && target.getId() === page(destination).getId()), field + ' / ' + label + ' → ' + destination);
        }
      }
      const hold = 'Pause — healthcare guidance', emergency = 'Stop — emergency guidance', ineligible = 'This service is not available', finish = 'Contact and optional feedback';
      route('safety.urgent', {No:'Age eligibility', Yes:emergency, Unsure:emergency});
      route('age_eligibility', {Yes:'Service location', No:ineligible});
      route('us_eligibility', {Yes:'Exercise suitability', No:ineligible, Unsure:ineligible});
      route('safety.pain_or_uncertainty', {No:'Healthcare advice', Yes:hold, Unsure:hold});
      route('safety.restrictions', {No:'Goals and training', Yes:hold, Unsure:hold});
      route('safety.followup', {No:finish, Yes:hold, Unsure:hold});
      check(!item('priority').asParagraphTextItem().isRequired(), 'Ranking several goals is optional');
      if (key === 'glutes') check(item('goal_text.secondary').getTitle().includes('front or back of your thighs'), 'Complementary thigh goal on existing item');
      const ack = item('privacy_notice_ack').asMultipleChoiceItem();
      check(ack.isRequired() && ack.getIndex() === 0, 'Required privacy acknowledgement before all questions');
      check(ack.getChoices().length === 1, 'One affirmative privacy acknowledgement');
      const contact = item('order_contact').asParagraphTextItem();
      check(contact.isRequired(), 'Contact required on eligible path');
      check(contact.getIndex() > page(finish).getIndex() && contact.getIndex() < page(emergency).getIndex(), 'Contact is restricted to eligible section');
      check(item('safety.followup').getIndex() < page(finish).getIndex(), 'Final safety gate precedes contact');
      check(page('Service location').getIndex() + 1 === item('us_eligibility').getIndex(), 'Location question in correct section');
      check(item('us_eligibility').getIndex() + 1 === page('Exercise suitability').getIndex(), 'Location section precedes detailed intake');
      for (const field of ['optional_feedback', 'preview_secondary_use_preference']) {
        check(!item(field).asMultipleChoiceItem().isRequired(), 'Optional and not purchase condition: ' + field);
      }
      check(item('preview_secondary_use_preference').asMultipleChoiceItem().getHelpText().includes('no permission is granted'), 'Learning preference is not research consent');
      for (const title of [emergency, ineligible, hold]) {
        check(page(title).getPageNavigationType() === FormApp.PageNavigationType.SUBMIT, 'Preceding page ends before ' + title);
      }
      if (key === 'mobility') {
        route('mobility_goal', {'Whole body':'Your mobility practice','Overhead reach':'Specific movement','Hip movement':'Specific movement','Squat or sit-to-stand':'Specific movement','Ankle movement':'Specific movement','Turning':'Specific movement','Other':'Specific movement'});
        for (const field of ['mobility_task', 'mobility_side', 'mobility_ability']) {
          check(item(field).getIndex() > page('Specific movement').getIndex() && item(field).getIndex() < page('Your mobility practice').getIndex(), 'Target-only mobility field: ' + field);
        }
      }
    } catch (err) {
      // Do not print exception text: provider errors can include IDs or personal data.
      failures.push('Read/check could not complete; inspect the closed form or original item map privately.');
    }
    reports.push({product:name, passed, failures, status:failures.length ? 'REVIEW' : 'CLOSED_STRUCTURE_PASS'});
  }
  Logger.log(JSON.stringify({scope:'Read-only checks of actual saved Forms; not browser submission, sharing audit, legal approval or release.', reports}, null, 2));
  if (reports.some(r => r.failures.length)) throw Error('One or more BFit Forms require review. Read execution log.');
  return reports;
}
