// Owner-reviewed source template. Run only in your own Apps Script after reviewing. Creates closed, unpublished test forms, not a real intake endpoint. No payment, email or trigger.
const BFitForms = [
  {
    "key": "mobility",
    "name": "Build Your Mobility",
    "weeks": 4,
    "price": 39.99,
    "fields": [
      [
        "mobility_goal",
        "Movement area / whole body",
        [
          "Whole body",
          "Overhead reach",
          "Hip movement",
          "Squat or sit-to-stand",
          "Ankle movement",
          "Turning",
          "Other"
        ],
        true
      ],
      [
        "mobility_task",
        "Describe the specific movement or everyday task that matters to you.",
        null,
        true
      ],
      [
        "mobility_side",
        "Side of the target movement",
        [
          "Both",
          "Left",
          "Right",
          "Not applicable",
          "Unsure"
        ],
        true
      ],
      [
        "mobility_ability",
        "Comfortable ability to enter, hold and leave the position; support needed, or not attempted. Do not test unfamiliar movement.",
        null,
        true
      ],
      [
        "mobility_priority",
        "Main movement priority",
        [
          "Range",
          "Control",
          "Strength within available range",
          "Maintain",
          "Unsure"
        ],
        true
      ],
      [
        "mobility_current",
        "Current relevant exercises, sets/time and effort, or none/unknown",
        null,
        true
      ],
      [
        "mobility_setup",
        "Stable support, floor access and equipment",
        null,
        true
      ],
      [
        "mobility_baseline",
        "Optional familiar comfortable observation, setup/side/unit if known",
        null,
        false
      ],
      [
        "mobility_frequency_preference",
        "Do you prefer shorter routines throughout the week or fewer longer sessions?",
        [
          "Shorter routines",
          "Fewer longer routines",
          "No preference",
          "Unsure"
        ],
        true
      ],
      [
        "mobility_familiarity",
        "Experience with mobility or stretching routines",
        [
          "None",
          "Occasional",
          "Regular",
          "Unsure"
        ],
        true
      ]
    ]
  },
  {
    "key": "conditioning",
    "name": "Build Your Conditioning",
    "weeks": 4,
    "price": 39.99,
    "fields": [
      [
        "cond_goal",
        "Conditioning goal",
        [
          "Keep going longer",
          "Recover between efforts",
          "Sustain a more demanding pace",
          "Support sport or lifting",
          "Maintain",
          "Unsure"
        ],
        true
      ],
      [
        "cond_mode",
        "Familiar available activity",
        [
          "Walking",
          "Cycling",
          "Rowing",
          "Running",
          "Elliptical",
          "Stairs",
          "Familiar circuit",
          "Other / needs review"
        ],
        true
      ],
      [
        "cond_baseline",
        "Recent comfortable activity, duration, effort and optional pace/distance; unknown is acceptable",
        null,
        true
      ],
      [
        "cond_week",
        "Recent conditioning sessions: number or range, days, activity, total/work minutes, effort and work/rest if known; none or unknown is valid",
        null,
        true
      ],
      [
        "cond_hard",
        "Are you accustomed to more demanding exercise? (Your earlier restrictions answer remains separate.)",
        [
          "Yes",
          "No",
          "Unsure"
        ],
        true
      ],
      [
        "cond_event",
        "Sport or event demands, if relevant",
        null,
        false
      ],
      [
        "cond_style_preference",
        "Which type of session do you prefer?",
        [
          "Steady activity",
          "Intervals",
          "A mixture",
          "No preference",
          "Unsure"
        ],
        false
      ],
      [
        "cond_measure",
        "What can you reliably record?",
        [
          "Time",
          "Distance or pace",
          "Machine output",
          "Effort or completion",
          "Unsure"
        ],
        false
      ]
    ]
  },
  {
    "key": "weekend_warrior",
    "name": "Weekend Warrior",
    "weeks": 4,
    "price": 39.99,
    "fields": [
      [
        "ww_priority",
        "Primary goal",
        [
          "Build consistency",
          "General strength",
          "General fitness",
          "Maintain",
          "Unsure"
        ],
        true
      ],
      [
        "ww_access",
        "Where can you realistically train?",
        [
          "Home only",
          "Gym only",
          "Home and gym",
          "Other or variable"
        ],
        true
      ],
      [
        "ww_disrupted",
        "Available days and minutes in an unusually busy week, or none",
        null,
        true
      ],
      [
        "ww_familiar",
        "Familiar strength movements and equipment, or none/unsure",
        null,
        true
      ],
      [
        "ww_cardio",
        "Comfortable cardio activity and duration, or none/unsure",
        null,
        true
      ],
      [
        "ww_fallback",
        "Likely schedule disruption",
        null,
        false
      ]
    ]
  },
  {
    "key": "glutes",
    "name": "Build Your Glutes",
    "weeks": 4,
    "price": 39.99,
    "fields": [
      [
        "gl_goal",
        "Primary goal",
        [
          "Glute muscle growth",
          "Strength alongside growth",
          "Maintain",
          "Unsure"
        ],
        true
      ],
      [
        "gl_current",
        "Current leg days, exercises, sets/reps, load and effort if known",
        null,
        true
      ],
      [
        "gl_patterns",
        "Familiar squat, hinge, hip thrust and single-leg movements, or none/unsure",
        null,
        true
      ],
      [
        "gl_access",
        "Equipment and alternatives",
        [
          "Home equipment",
          "Gym equipment",
          "Both",
          "Other or variable"
        ],
        true
      ],
      [
        "gl_other",
        "Other sport, lifting or cardio affecting leg recovery",
        null,
        true
      ],
      [
        "gl_baseline",
        "Optional familiar lift, setup, load, reps and effort; no max test or body photos",
        null,
        false
      ]
    ]
  }
];
function buildBFitDraftForms(){
 const props=PropertiesService.getScriptProperties();
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const out=[];
  for(const p of BFitForms){
   const key="BFIT_DRAFT_FORM_"+p.key; // existing v0.1 draft IDs are deliberately not overwritten; review before migration
   if(props.getProperty(key)){out.push({product:p.key,status:"exists_or_partial_review_before_rebuild",id:props.getProperty(key)});continue;}
   const form=FormApp.create("DRAFT / FICTIONAL TEST — "+p.name,false);
   props.setProperty(key,form.getId());
   form.setDescription("Closed owner-test form for "+p.weeks+" weeks, proposed one-time $"+p.price+". Use fictional answers only. This is not a live service, medical clearance, consent, order or payment. Do not enter health records or real contact details.");
   form.setCollectEmail(false);form.setPublishingSummary(false);form.setProgressBar(true);
   form.setConfirmationMessage("Fictional test only. No request accepted, program generated or payment taken. If you selected a safety hold, follow the guidance shown before submitting.");
   form.setAcceptingResponses(false);
   const map={product:p.key,questionnaire_version:"draft-form-v0.2",items:{}};
   function question(id,title,options,required=true){const item=options?form.addMultipleChoiceItem():form.addParagraphTextItem();item.setTitle(title).setRequired(required);if(options)item.setChoiceValues(options);map.items[id]=item.getId();return item;}
   function gate(id,title){const item=form.addMultipleChoiceItem().setTitle(title).setRequired(true);map.items[id]=item.getId();return item;}
   function page(title,help){const item=form.addPageBreakItem().setTitle(title);if(help)item.setHelpText(help);return item;}
   const urgent=gate("safety.urgent","Do you currently have severe or emergency symptoms, or are you unsure whether symptoms are urgent?");
   const agePage=page("Age eligibility","Proposed adult-only pilot, pending owner approval.");
   const age=gate("age_eligibility","Are you 18 or older?");
   const painPage=page("Exercise suitability");
   const pain=gate("safety.pain_or_uncertainty","Are you experiencing pain during exercise or unsure whether exercise is appropriate?");
   const restrictionPage=page("Healthcare advice");
   const restriction=gate("safety.restrictions","Has a qualified healthcare professional advised you to avoid or modify exercise, or do you have relevant restrictions?");
   const details=page("Goals and training","Answer from familiar, comfortable activity; do not test yourself to complete this form. If new concerning symptoms arise, stop and use the safety guidance.");
   question("goal_text.primary","What would you like to improve?",null);
   question("goal_text.secondary","Anything else you want to work toward? (optional)",null,false);
   question("goal_text.success","How would you know the plan is helping?",null);
   question("priority","If we could focus on one thing, what would it be?",null);
   question("experience","Recent training frequency",["None","Occasional","Regular","Competitive training","Unsure"]);
   question("existing_training","Current workouts, sports, physical work: days, duration, effort; none or unknown is valid",null);
   question("calendar","Available days and minutes for each, including variable weeks",null);
   question("equipment","Available location, equipment and practical limitations",null);
   question("preferences","Movement or schedule preferences (optional)",null,false);
   question("recent_recovery","Recent recovery",["Typical","Unusually tired or sore without concerning symptoms","Unsure about recovery without concerning symptoms"]);
   question("phase","Season or event if relevant (optional)",null,false);
   let mobilityRoute=null;
   if(p.key==="mobility"){
    const goal=p.fields.find(f=>f[0]==="mobility_goal");
    const goalPage=page("Movement focus");
    const choice=gate(goal[0],goal[1]);
    const targeted=page("Specific movement");
    const targetIds=["mobility_task","mobility_side","mobility_ability"];
    for(const f of p.fields.filter(f=>targetIds.includes(f[0])))question(...f);
    const common=page("Your mobility practice");
    for(const f of p.fields.filter(f=>f[0]!=="mobility_goal"&&!targetIds.includes(f[0])))question(...f);
    mobilityRoute={choice,goal,targeted,common};
   }else{
    for(const f of p.fields)question(...f);
   }
   const recheckPage=page("Final safety check");
   const recheck=gate("safety.followup","Did any of your answers raise pain, concerning symptoms, or uncertainty about exercise suitability?");
   const finish=page("Fictional contact and optional preferences","A coach must review all information before any acceptance. In this draft, use a fictional contact only; no actual terms or consent are collected.");
   question("order_contact_test","Fictional contact email, e.g. test@example.invalid",null);
   question("optional_feedback","Would you consider optional training feedback?",["Yes","No","Decide later"],false);
   question("preview_secondary_use_preference","Would you consider a separate de-identified learning permission request? (test preference only, not consent)",["Yes","No","Decide later"],false);
   const emergency=page("Stop — emergency guidance","Seek emergency help immediately for severe or emergency symptoms (911 in the US). If unsure whether symptoms are urgent, seek prompt appropriate healthcare guidance. Do not wait for a coach. Close this form without submitting. No payment or program.");
   const minor=page("This pilot cannot accept the request","Proposed adult pilot only. Close this form without submitting. No payment or program.");
   const hold=page("Pause — healthcare guidance","Stop the affected exercise or workout. Contact a qualified healthcare professional before returning to affected exercise. Close this form without submitting. No payment or program.");
   // A page-break navigation setting applies to the page BEFORE that break.
   // If the previous page finishes normally, submit instead of falling through into a hold page.
   emergency.setGoToPage(FormApp.PageNavigationType.SUBMIT);
   minor.setGoToPage(FormApp.PageNavigationType.SUBMIT);
   hold.setGoToPage(FormApp.PageNavigationType.SUBMIT);
   function route(item,choices){item.setChoices(choices.map(([label,target])=>item.createChoice(label,target)));}
   route(urgent,[["No",agePage],["Yes",emergency],["Unsure",emergency]]);
   route(age,[["Yes",painPage],["No",minor]]);
   route(pain,[["No",restrictionPage],["Yes",hold],["Unsure",hold]]);
   route(restriction,[["No",details],["Yes",hold],["Unsure",hold]]);
   route(recheck,[["No",finish],["Yes",hold],["Unsure",hold]]);
   if(mobilityRoute){const {choice,goal,targeted,common}=mobilityRoute;route(choice,goal[2].map(label=>[label,label==="Whole body"?common:targeted]));}
   // Form remains closed. Native branch endings may still offer Submit when published;
   // do not consider this a hard no-data gate. No owner authorization to publish.
   props.setProperty(key+"_MAP",JSON.stringify(map));
   out.push({product:p.key,status:"closed_unpublished_draft",id:form.getId(),edit:form.getEditUrl(),map});
  }
  Logger.log(JSON.stringify(out,null,2));
 } finally {lock.releaseLock();}
}
