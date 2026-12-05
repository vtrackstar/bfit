# BFit copy-and-paste pack — all 36 offerings
**Restricted Sandbox draft; no real orders, public intake, provider writes or emails.** Existing four verified forms are preserved. New copy is provisional until actual field IDs, branch behavior, access, scope and effective terms are reviewed. The structured JSON beside this document is the mapping source. Use only owner-provided fictional inputs. Do not paste these test labels into live service forms.

## Public website / feedback invitation
I’ve been working on BFit and would love your feedback on the site, the services and their prices. Explore the free guides and choose a service to try the sample purchase steps. The sample doesn’t take a real payment or create an order. Please tell me what’s clear, confusing or missing. If you’d like to try a private practice checkout, contact me first. Please don’t share health information or payment details in your feedback.

Hub: https://vtrackstar.github.io/bfit/\nStorefront: https://bfittraining.tiiny.site/#purchase-preview (only after updated upload is verified).

## Screen, field labels and hold copy

### BFit — Sample service request
Thanks for taking a look at BFit. Choose a service and use the sample information I’ve provided. This is a practice request. Please don’t enter real personal, health or card details. I’ll review your answers before sending a test payment link. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply.

- **Are you having emergency symptoms, or are you unsure whether your symptoms are urgent?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.urgent`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Choices: Yes / No / Not sure.
- **Are you 18 or older?** — MULTIPLE_CHOICE; required when shown. Internal key: `age_eligibility`. The planned paid services are for adults. Choices: Yes / No.
- **Are you in the United States?** — MULTIPLE_CHOICE; required when shown. Internal key: `us_eligibility`. I plan to start by working with customers in the United States. Choices: Yes / No.
- **Do you have pain during exercise, unusual pain, or doubts about whether you should exercise?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.pain_or_uncertainty`. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.
- **Has a healthcare professional told you to avoid or change exercise, or are there other restrictions I need to review?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.restrictions`. Follow your healthcare professional’s advice. Please do not include medical records or diagnoses. Choices: Yes / No / Not sure.
- **Which BFit service would you like help with?** — LIST; required when shown. Internal key: `program_key`. Choose one. The price and details are on the storefront. Choices: Build Your Foundation / Get Back Into Fitness / Active After 50 / Build Your Strength / Build Your Physique / Build Your Endurance / Build Your Speed / Build Your Jump / Build Your Agility / Build Your Athleticism / Build Your Power / Hybrid Athlete / Horizontal Jumps / Vertical Jump Performance / 100m / 200m Sprints / 400m Performance / Speed-Based 800m / High Jump / Distance Running / Football Performance / Basketball Performance / Soccer Performance / Volleyball Performance / Wrestling Performance / Premium Individual Coaching / Elite Individual Coaching / Exercise Reviews — 1 review / Exercise Reviews — 3 reviews / Exercise Reviews — 5 reviews / Athletic Reviews — 1 review / Athletic Reviews — 3 reviews / Athletic Reviews — 5 reviews.
- **What would you like me to help you improve?** — PARAGRAPH_TEXT; required when shown. Internal key: `fit_goal`. Tell me the main goal in your own words. If you are unsure which service fits, say so.
- **What training or activity are you already doing?** — PARAGRAPH_TEXT; required when shown. Internal key: `fit_context`. Include your recent experience, usual days and approximate time. If you play a sport, include your practices and games. If you want a video review, name the familiar movement. None or not sure is fine.
- **What time, space, equipment or coaching support do you have?** — PARAGRAPH_TEXT; required when shown. Internal key: `fit_access`. For sport or jump training, tell me about suitable facilities and technical coaching. For video reviews, describe your familiar recording setup. For coaching, describe the support you want. None or not sure is fine.
- **Please review the privacy information above.** — MULTIPLE_CHOICE; required when shown. Internal key: `privacy_notice_ack`. Sample information only; no personal, health or payment details. Choices: I have read the sample privacy information..
- **Please review the sample service and test information above.** — MULTIPLE_CHOICE; required when shown. Internal key: `terms_ack`. This is not an order or acceptance of a real offer. Choices: I understand this is a sample request and no real purchase is being made..
- **Owner test email** — TEXT; required when shown. Internal key: `order_contact`. Use only the test email I’ve provided. Don’t enter your own email or anyone else’s.

Each branching question must be last in its own section. Continue only on the exact allowed answer. All other choices end at the matching stop section. Never route a hold into contact, acknowledgement or checkout.
- safety.urgent: No → next; Yes / Not sure → emergency-stop.
- age_eligibility: Yes → next; No → eligibility-stop.
- us_eligibility: Yes → next; No → eligibility-stop.
- safety.pain_or_uncertainty: No → next; Yes / Not sure → suitability-stop.
- safety.restrictions: No → next; Yes / Not sure → suitability-stop.

Confirmation: Sample request received. I’ll review your answers before sending a test payment link. No order or payment has been created.

### BFit — Sample General Fitness questionnaire
I use these answers to build your training around your goals, current routine, time and equipment. Use only the sample answers and test order reference I’ve provided. Don’t perform new exercise tests or enter real health details. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply.

Branch choices (exact label → section):
- Build Your Foundation → route_foundation
- Get Back Into Fitness → route_return-to-fitness
- Active After 50 → route_active-after-50
Shared questions (place service selector last):
- **What is your test order reference?** — TEXT; required when shown. Internal key: `order_reference`. Copy the order code beginning with TEST- from my test message.
- **Owner test email** — TEXT; required when shown. Internal key: `order_contact`. Use the same test email I provided.
- **What would you like to improve by the end of this program?** — PARAGRAPH_TEXT; required when shown. Internal key: `goal_text.primary`. Tell me what matters most and what progress would look like for you. If you have other goals, tell me what you want to maintain or keep practicing.
- **What does your usual training week look like?** — PARAGRAPH_TEXT; required when shown. Internal key: `existing_training`. Tell me which days you train and what you normally do. Include sets, reps, weights, minutes and how hard it feels, if you know them. Include sports, classes and physically demanding work, plus how well you’ve been recovering or any unusual tiredness. None or not sure is fine. Don’t do a new exercise test to answer.
- **Which days can you train, and how much time do you have on each day?** — PARAGRAPH_TEXT; required when shown. Internal key: `calendar`. Include practices, games or competitions, shifts, travel, busy weeks and any days you prefer to keep free. If you play a sport, tell me whether you’re in season, preparing for it or in the off-season, and about upcoming events.
- **Where will you train, and what equipment and space can you use?** — PARAGRAPH_TEXT; required when shown. Internal key: `equipment`. Tell me about sturdy supports, training surfaces, equipment you know how to use, and movements you like or prefer to avoid. None or not sure is fine.
- **Which training program did you select?** — LIST; required when shown. Internal key: `program_key`. Select the same program as your test order. Choices: Build Your Foundation / Get Back Into Fitness / Active After 50.

After each selected section, go to the shared final safety question, never fall through to another service. - **Since your first request, have you had pain, concerning symptoms, restrictions, or uncertainty about exercise?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.followup`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.

Confirmation: Sample questionnaire received. I’ll review it before writing anything. No real program has been ordered.

### BFit — Sample Physical Development questionnaire
I use these answers to build your training around your goals, current routine, time and equipment. Use only the sample answers and test order reference I’ve provided. Don’t perform new exercise tests or enter real health details. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply.

Branch choices (exact label → section):
- Build Your Strength → route_strength
- Build Your Physique → route_physique
- Build Your Endurance → route_endurance
Shared questions (place service selector last):
- **What is your test order reference?** — TEXT; required when shown. Internal key: `order_reference`. Copy the order code beginning with TEST- from my test message.
- **Owner test email** — TEXT; required when shown. Internal key: `order_contact`. Use the same test email I provided.
- **What would you like to improve by the end of this program?** — PARAGRAPH_TEXT; required when shown. Internal key: `goal_text.primary`. Tell me what matters most and what progress would look like for you. If you have other goals, tell me what you want to maintain or keep practicing.
- **What does your usual training week look like?** — PARAGRAPH_TEXT; required when shown. Internal key: `existing_training`. Tell me which days you train and what you normally do. Include sets, reps, weights, minutes and how hard it feels, if you know them. Include sports, classes and physically demanding work, plus how well you’ve been recovering or any unusual tiredness. None or not sure is fine. Don’t do a new exercise test to answer.
- **Which days can you train, and how much time do you have on each day?** — PARAGRAPH_TEXT; required when shown. Internal key: `calendar`. Include practices, games or competitions, shifts, travel, busy weeks and any days you prefer to keep free. If you play a sport, tell me whether you’re in season, preparing for it or in the off-season, and about upcoming events.
- **Where will you train, and what equipment and space can you use?** — PARAGRAPH_TEXT; required when shown. Internal key: `equipment`. Tell me about sturdy supports, training surfaces, equipment you know how to use, and movements you like or prefer to avoid. None or not sure is fine.
- **Which training program did you select?** — LIST; required when shown. Internal key: `program_key`. Select the same program as your test order. Choices: Build Your Strength / Build Your Physique / Build Your Endurance.

After each selected section, go to the shared final safety question, never fall through to another service. - **Since your first request, have you had pain, concerning symptoms, restrictions, or uncertainty about exercise?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.followup`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.

Confirmation: Sample questionnaire received. I’ll review it before writing anything. No real program has been ordered.

### BFit — Sample Athletic Development questionnaire
I use these answers to build your training around your goals, current routine, time and equipment. Use only the sample answers and test order reference I’ve provided. Don’t perform new exercise tests or enter real health details. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply.

Branch choices (exact label → section):
- Build Your Speed → route_speed
- Build Your Jump → route_jump
- Build Your Agility → route_agility
- Build Your Athleticism → route_athleticism
- Build Your Power → route_power
- Hybrid Athlete → route_hybrid-athlete
Shared questions (place service selector last):
- **What is your test order reference?** — TEXT; required when shown. Internal key: `order_reference`. Copy the order code beginning with TEST- from my test message.
- **Owner test email** — TEXT; required when shown. Internal key: `order_contact`. Use the same test email I provided.
- **What would you like to improve by the end of this program?** — PARAGRAPH_TEXT; required when shown. Internal key: `goal_text.primary`. Tell me what matters most and what progress would look like for you. If you have other goals, tell me what you want to maintain or keep practicing.
- **What does your usual training week look like?** — PARAGRAPH_TEXT; required when shown. Internal key: `existing_training`. Tell me which days you train and what you normally do. Include sets, reps, weights, minutes and how hard it feels, if you know them. Include sports, classes and physically demanding work, plus how well you’ve been recovering or any unusual tiredness. None or not sure is fine. Don’t do a new exercise test to answer.
- **Which days can you train, and how much time do you have on each day?** — PARAGRAPH_TEXT; required when shown. Internal key: `calendar`. Include practices, games or competitions, shifts, travel, busy weeks and any days you prefer to keep free. If you play a sport, tell me whether you’re in season, preparing for it or in the off-season, and about upcoming events.
- **Where will you train, and what equipment and space can you use?** — PARAGRAPH_TEXT; required when shown. Internal key: `equipment`. Tell me about sturdy supports, training surfaces, equipment you know how to use, and movements you like or prefer to avoid. None or not sure is fine.
- **Which training program did you select?** — LIST; required when shown. Internal key: `program_key`. Select the same program as your test order. Choices: Build Your Speed / Build Your Jump / Build Your Agility / Build Your Athleticism / Build Your Power / Hybrid Athlete.

After each selected section, go to the shared final safety question, never fall through to another service. - **Since your first request, have you had pain, concerning symptoms, restrictions, or uncertainty about exercise?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.followup`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.

Confirmation: Sample questionnaire received. I’ll review it before writing anything. No real program has been ordered.

### BFit — Sample Sports Performance questionnaire
I use these answers to build your training around your goals, current routine, time and equipment. Use only the sample answers and test order reference I’ve provided. Don’t perform new exercise tests or enter real health details. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply.

Branch choices (exact label → section):
- Horizontal Jumps → route_horizontal-jumps
- Vertical Jump Performance → route_vertical-jump-performance
- 100m / 200m Sprints → route_short-sprints
- 400m Performance → route_400m
- Speed-Based 800m → route_800m
- High Jump → route_high-jump
- Distance Running → route_distance-running
- Football Performance → route_football
- Basketball Performance → route_basketball
- Soccer Performance → route_soccer
- Volleyball Performance → route_volleyball
- Wrestling Performance → route_wrestling
Shared questions (place service selector last):
- **What is your test order reference?** — TEXT; required when shown. Internal key: `order_reference`. Copy the order code beginning with TEST- from my test message.
- **Owner test email** — TEXT; required when shown. Internal key: `order_contact`. Use the same test email I provided.
- **What would you like to improve by the end of this program?** — PARAGRAPH_TEXT; required when shown. Internal key: `goal_text.primary`. Tell me what matters most and what progress would look like for you. If you have other goals, tell me what you want to maintain or keep practicing.
- **What does your usual training week look like?** — PARAGRAPH_TEXT; required when shown. Internal key: `existing_training`. Tell me which days you train and what you normally do. Include sets, reps, weights, minutes and how hard it feels, if you know them. Include sports, classes and physically demanding work, plus how well you’ve been recovering or any unusual tiredness. None or not sure is fine. Don’t do a new exercise test to answer.
- **Which days can you train, and how much time do you have on each day?** — PARAGRAPH_TEXT; required when shown. Internal key: `calendar`. Include practices, games or competitions, shifts, travel, busy weeks and any days you prefer to keep free. If you play a sport, tell me whether you’re in season, preparing for it or in the off-season, and about upcoming events.
- **Where will you train, and what equipment and space can you use?** — PARAGRAPH_TEXT; required when shown. Internal key: `equipment`. Tell me about sturdy supports, training surfaces, equipment you know how to use, and movements you like or prefer to avoid. None or not sure is fine.
- **Which training program did you select?** — LIST; required when shown. Internal key: `program_key`. Select the same program as your test order. Choices: Horizontal Jumps / Vertical Jump Performance / 100m / 200m Sprints / 400m Performance / Speed-Based 800m / High Jump / Distance Running / Football Performance / Basketball Performance / Soccer Performance / Volleyball Performance / Wrestling Performance.

After each selected section, go to the shared final safety question, never fall through to another service. - **Since your first request, have you had pain, concerning symptoms, restrictions, or uncertainty about exercise?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety.followup`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.

Confirmation: Sample questionnaire received. I’ll review it before writing anything. No real program has been ordered.

### BFit — Sample coaching onboarding
Use the sample plan and test email I’ve provided. I review your coaching request and answers before offering a monthly plan. This is a practice form, not a real sign-up.

- **Which coaching plan did we discuss?** — LIST; required when shown. Internal key: `service_key`. Choose the same plan as your test request. Choices: Premium Individual Coaching / Elite Individual Coaching.
- **Owner test email** — TEXT; required when shown. Internal key: `contact_verified`. Use the test email I provided. I’ll check the contact details separately.
- **What would you most like to achieve with ongoing coaching?** — PARAGRAPH_TEXT; required when shown. Internal key: `goal`. Describe your priorities, current experience and what kind of support you want.
- **What does your usual training week look like?** — PARAGRAPH_TEXT; required when shown. Internal key: `existing_training`. Tell me which days you train and what you normally do. Include sets, reps, weights, minutes and how hard it feels, if you know them. Include sports, classes and physically demanding work, plus how well you’ve been recovering or any unusual tiredness. None or not sure is fine. Don’t do a new exercise test to answer.
- **Which days can you train, and how much time do you have on each day?** — PARAGRAPH_TEXT; required when shown. Internal key: `calendar`. Include practices, games or competitions, shifts, travel, busy weeks and any days you prefer to keep free. If you play a sport, tell me whether you’re in season, preparing for it or in the off-season, and about upcoming events.
- **Where will you train, and what equipment and space can you use?** — PARAGRAPH_TEXT; required when shown. Internal key: `equipment`. Tell me about sturdy supports, training surfaces, equipment you know how to use, and movements you like or prefer to avoid. None or not sure is fine.
- **Since we reviewed your answers, has anything changed that makes you concerned about exercising?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety_review`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.
- **Please review the sample coaching plan and communication schedule.** — MULTIPLE_CHOICE; required when shown. Internal key: `terms_review`. Sample only. This does not enroll you or accept a real subscription. Choices: I have reviewed the sample coaching plan..

Confirmation: I’ve received your sample coaching answers. I’ll review the details before setting up coaching.

### BFit — Sample video review details
Tell me which movement you want feedback on and what you’d like help with. Do not upload real footage, health information or card details. One review covers one movement. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply.

- **Which Video Review package did you select?** — LIST; required when shown. Internal key: `service_key`. Choose the same package as your test order. Choices: Exercise Reviews — 1 review / Exercise Reviews — 3 reviews / Exercise Reviews — 5 reviews / Athletic Reviews — 1 review / Athletic Reviews — 3 reviews / Athletic Reviews — 5 reviews.
- **What is your test order reference?** — TEXT; required when shown. Internal key: `order_reference`. Copy the order code beginning with TEST- from my test message.
- **Owner test email** — TEXT; required when shown. Internal key: `contact_verified`. Use the test email I provided. I’ll check the contact details separately.
- **Which familiar movement would you like reviewed?** — PARAGRAPH_TEXT; required when shown. Internal key: `movement`. Each review covers one movement. Don’t record or send real video for this test.
- **What would you like feedback on?** — PARAGRAPH_TEXT; required when shown. Internal key: `review_goal`. For example, the setup, technique or a particular part of a familiar movement.
- **Is this a movement you already know and can practice comfortably?** — MULTIPLE_CHOICE; required when shown. Internal key: `familiar_movement`. Do not attempt an unfamiliar movement or maximum effort just for a review. Choices: Yes / No / Not sure.
- **Please read the sample instructions for sending a video privately.** — MULTIPLE_CHOICE; required when shown. Internal key: `private_submission_consent`. For a real review, send only video you have permission to share, using the private method I provide. Don’t send video for this test. I’ll ask separately if I want to share anything publicly for marketing. Choices: I have read the sample private submission instructions..
- **Have you had pain, concerning symptoms, restrictions or uncertainty about this movement?** — MULTIPLE_CHOICE; required when shown. Internal key: `safety_review`. If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Choices: Yes / No / Not sure.

Confirmation: Sample review details received. No footage was uploaded and no review credit has been used.

### Hold sections (end submission; no payment)
**Stop and get help** (`emergency-stop`)

If you have chest pain, fainting, severe trouble breathing, or other emergency symptoms, stop and call emergency services (911 in the US). Do not wait for me to reply. This sample request will stop here. Do not continue to payment.

**This service is not available for this request** (`eligibility-stop`)

The planned paid services are for adults in the United States. You can still browse the free guides. I won’t send a payment link for this request.

**Let’s review this before you train** (`suitability-stop`)

Do not try a new exercise to answer this. Normal muscle effort, ordinary fatigue and familiar mild soreness are different from pain or uncertainty. If you have pain or are unsure what you are feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. For emergency symptoms, stop and seek emergency help immediately. Follow your healthcare professional’s restrictions. I won’t send a payment link until we’ve reviewed this. If your circumstances change, contact me for a new review.

## Program-specific questions and coach scope checks

### Build Your Mobility — $39.99 / 4 weeks
Preserve actual current form, choices, mapping and conditional behavior. Existing discovery labels (not an instruction to rename):
- `goal_text.primary`: What would you like to improve?
- `existing_training`: Current workouts, sports, physical work: days, duration, effort; none or unknown is valid
- `calendar`: Available days and minutes for each, including variable weeks
- `equipment`: Available location, equipment and practical limitations
- `safety.followup`: Did any of your answers raise pain, concerning symptoms, or uncertainty about exercise suitability?
- `mobility_goal`: Movement area / whole body
- `mobility_task`: Describe the specific movement or everyday task that matters to you.
- `mobility_side`: Side of the target movement
- `mobility_ability`: Comfortable ability to enter, hold and leave the position; support needed, or not attempted. Do not test unfamiliar movement.
- `mobility_priority`: Main movement priority
- `mobility_current`: Current relevant exercises, sets/time and effort, or none/unknown
- `mobility_setup`: Stable support, floor access and equipment
- `mobility_frequency_preference`: Do you prefer shorter routines throughout the week or fewer longer sessions?
- `mobility_familiarity`: Experience with mobility or stretching routines
Preserve whole-body path skipping target task, side and ability.

### Build Your Conditioning — $39.99 / 4 weeks
Preserve actual current form, choices, mapping and conditional behavior. Existing discovery labels (not an instruction to rename):
- `goal_text.primary`: What would you like to improve?
- `existing_training`: Current workouts, sports, physical work: days, duration, effort; none or unknown is valid
- `calendar`: Available days and minutes for each, including variable weeks
- `equipment`: Available location, equipment and practical limitations
- `safety.followup`: Did any of your answers raise pain, concerning symptoms, or uncertainty about exercise suitability?
- `cond_goal`: Conditioning goal
- `cond_mode`: Familiar available activity
- `cond_baseline`: Recent comfortable activity, duration, effort and optional pace/distance; unknown is acceptable
- `cond_week`: Recent conditioning sessions: number or range, days, activity, total/work minutes, effort and work/rest if known; none or unknown is valid
- `cond_hard`: Are you accustomed to more demanding exercise? (Your earlier restrictions answer remains separate.)

### Weekend Warrior — $39.99 / 4 weeks
Preserve actual current form, choices, mapping and conditional behavior. Existing discovery labels (not an instruction to rename):
- `goal_text.primary`: What would you like to improve?
- `existing_training`: Current workouts, sports, physical work: days, duration, effort; none or unknown is valid
- `calendar`: Available days and minutes for each, including variable weeks
- `equipment`: Available location, equipment and practical limitations
- `safety.followup`: Did any of your answers raise pain, concerning symptoms, or uncertainty about exercise suitability?
- `ww_priority`: Primary goal
- `ww_access`: Where can you realistically train?
- `ww_disrupted`: Available days and minutes in an unusually busy week, or none
- `ww_familiar`: Familiar strength movements and equipment, or none/unsure
- `ww_cardio`: Comfortable cardio activity and duration, or none/unsure

### Build Your Glutes — $39.99 / 4 weeks
Preserve actual current form, choices, mapping and conditional behavior. Existing discovery labels (not an instruction to rename):
- `goal_text.primary`: What would you like to improve?
- `existing_training`: Current workouts, sports, physical work: days, duration, effort; none or unknown is valid
- `calendar`: Available days and minutes for each, including variable weeks
- `equipment`: Available location, equipment and practical limitations
- `safety.followup`: Did any of your answers raise pain, concerning symptoms, or uncertainty about exercise suitability?
- `gl_goal`: Primary goal
- `gl_current`: Current leg days, exercises, sets/reps, load and effort if known
- `gl_patterns`: Familiar squat, hinge, hip thrust and single-leg movements, or none/unsure
- `gl_access`: Equipment and alternatives
- `gl_other`: Other sport, lifting or cardio affecting leg recovery

### Build Your Foundation — $39.99 / 4 weeks
- **Which familiar strength exercises do you know?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_foundation_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **How often do you currently strength train?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_foundation_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What would make a routine easier for you to stick with?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_foundation_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Beginner or inconsistent strength training; familiar movements, manageable starting schedule and recovery.
End-of-block review: Comfortable repeatable movement and consistent sessions, not a mandatory max test.

### Get Back Into Fitness — $39.99 / 4 weeks
- **What was your usual routine before the break?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_return_to_fitness_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **How long have you been away?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_return_to_fitness_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What familiar activities are you comfortably doing now?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_return_to_fitness_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Return after ordinary time away; hold if return involves unresolved injury, restrictions or uncertainty.
End-of-block review: Current comfortable workload and consistency; do not restore historical loads automatically.

### Active After 50 — $39.99 / 4 weeks
- **Which everyday tasks matter most?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_active_after_50_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What familiar activities do you do comfortably?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_active_after_50_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What stable support and standing, seated or floor options are available?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_active_after_50_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: US adults 50+; everyday tasks, balance, stable support and accessible options; review falls or uncertain suitability rather than prescribe rehabilitation.
End-of-block review: Repeat familiar task under the same conditions; confidence and consistency, no forced floor or balance test.

### Build Your Strength — $69.99 / 8 weeks
- **Which lifts you already know would you most like to improve?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_strength_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Tell me about recent sets, reps, weights and how hard they felt, if you know.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_strength_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What is your lifting experience?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_strength_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Experienced or suitable beginner strength priorities; weekly workload, familiar lifts and effort, integrate existing lifting.
End-of-block review: Comparable familiar working sets and effort, no required 1RM.

### Build Your Physique — $69.99 / 8 weeks
- **Which muscle groups are priorities?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_physique_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe current weekly sets, reps and effort for those areas.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_physique_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Which familiar exercise variations work for you?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_physique_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Muscle development priorities and current training volume; account for overlapping sets and recovery.
End-of-block review: Comparable training performance and consistency; no promise of appearance changes.

### Build Your Endurance — $69.99 / 8 weeks
- **Which endurance activity do you want to improve, such as walking, cycling or running?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_endurance_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **How long have you recently been able to do that activity, and how hard did it feel?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_endurance_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **How many days a week do you do endurance exercise, and for how many minutes?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_endurance_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Familiar aerobic activity and sustained-effort goal; distinguish from repeated efforts or a race plan.
End-of-block review: Comparable duration/pace/effort for a familiar session; no required maximal effort.

### Build Your Speed — $89.99 / 8 weeks
- **What part of running or sprinting do you want to improve?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_speed_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe familiar recent sprint distances, reps, rest and effort.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_speed_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What surface and space to slow down are available?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_speed_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Appropriate running surface and braking space, familiar sprint exposure, gradual load.
End-of-block review: Comparable established task under similar conditions; no mandatory max sprint.

### Build Your Jump — $89.99 / 8 weeks
- **What kind of jump do you want to improve?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_jump_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Tell me about jumps and landings you already practice, and how much you do.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_jump_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What surface and space are available?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_jump_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Appropriate landing surface/space, familiar jumping/landing, current weekly jump workload.
End-of-block review: Comparable familiar jump task only when appropriate; no forced maximum or new jump.

### Build Your Agility — $89.99 / 8 weeks
- **Which stopping, turning or reaction tasks matter?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_agility_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe familiar braking and direction changes.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_agility_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What space, surface and optional partner or cues are available?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_agility_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Braking and planned direction change; reaction work only with suitable cue/partner and safe space.
End-of-block review: Compare familiar movement task under like conditions; planned direction changes are not reactive agility.

### Build Your Athleticism — $89.99 / 8 weeks
- **Which athletic abilities do you want to improve most? Put them in order of importance.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_athleticism_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe existing speed, jump, lifting and conditioning work.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_athleticism_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What practices and games fill your week?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_athleticism_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Rank develop/maintain/practice priorities; integrate sport and weekly overlap without developing every quality maximally.
End-of-block review: Review goal-relevant familiar observations and training consistency.

### Build Your Power — $89.99 / 8 weeks
- **Which familiar explosive task matters?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_power_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What strength and explosive exercises do you know?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_power_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe recent workload and effort.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_power_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Familiar strength and explosive exercises, suitable setup; no mandatory maximal lift or explosive test.
End-of-block review: Compare established movement quality or repeatable performance under suitable conditions.

### Hybrid Athlete — $89.99 / 8 weeks
- **Which strength and endurance goals matter most? Put them in order of importance.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_hybrid_athlete_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe current lifting days and workload.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_hybrid_athlete_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe aerobic days, activities, minutes and effort.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_hybrid_athlete_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Coordinate strength and endurance priorities, calendar, recovery and competing sessions; no automatic phase model for recreational training.
End-of-block review: Review relevant familiar lift and aerobic activity performance separately.

### Horizontal Jumps — $119.99 / 12 weeks
- **Long jump, triple jump or both?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_horizontal_jumps_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe familiar approach, takeoff, jump and sprint workload.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_horizontal_jumps_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Where do you train, who helps with event technique, and when are your meets?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_horizontal_jumps_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Established long/triple jump athlete with suitable runway, landing facility and technical coaching; event-specific technical work only within verified scope.
End-of-block review: Familiar approach/jump observation and weekly load; no new maximal attempt.

### Vertical Jump Performance — $119.99 / 12 weeks
- **What type of vertical jump that you already practice do you want to improve?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_vertical_jump_performance_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe weekly jump workload and familiar strength training.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_vertical_jump_performance_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What sport practices and competitions are scheduled?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_vertical_jump_performance_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Established jump practice; coordinate jump workload, landing and sport calendar.
End-of-block review: Compare established jump task in consistent conditions if appropriate.

### 100m / 200m Sprints — $119.99 / 12 weeks
- **100m, 200m or both?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_short_sprints_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Tell me about the track distances, reps and rest periods you’ve been using recently.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_short_sprints_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Where do you sprint, how much room do you have to slow down, and when are your meets?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_short_sprints_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Established short sprint athlete, adequate surface and room to slow down; concurrent phase priorities and meet calendar.
End-of-block review: Existing training splits or repeatable familiar session; no required maximum speed test.

### 400m Performance — $119.99 / 12 weeks
- **Describe recent sprint and event-specific work.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_400m_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What interval distances, recovery and effort are familiar?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_400m_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What track access and meet schedule do you have?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_400m_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Established event athlete; integrate sprint, event conditioning and meet demands, phase-prioritize.
End-of-block review: Existing comparable sessions, effort and recovery; no mandatory race simulation.

### Speed-Based 800m — $119.99 / 12 weeks
- **Describe recent aerobic, speed and event-specific work.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_800m_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **How many days do you run each week, and how much running do you do in total?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_800m_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What track access and meet schedule do you have?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_800m_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Established event athlete; speed-oriented priority does not eliminate aerobic preparation; consider weekly running and meet calendar.
End-of-block review: Existing comparable running/speed observations, effort and recovery.

### High Jump — $119.99 / 12 weeks
- **Describe familiar approach and jump experience.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_high_jump_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **How many approach runs and jumps have you been doing recently?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_high_jump_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Where do you train, who helps with event technique, and when are your meets?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_high_jump_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Established high jumper with suitable landing facility and technical coach; no unsupported technical coaching or unsafe setup.
End-of-block review: Existing familiar approach or physical preparation observations; no mandatory attempt.

### Distance Running — $119.99 / 12 weeks
- **Which distance and event date are you preparing for?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_distance_running_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What is your current weekly running time or distance?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_distance_running_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Describe a familiar longer run, effort and running surfaces.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_distance_running_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Regular runner, supported event distance and available training time require coach review; no auto mileage escalation.
End-of-block review: Existing comparable pace/duration/effort and consistency; no mandatory race test.

### Football Performance — $119.99 / 12 weeks
- **Which position and role do you play?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_football_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What practices, games and contact/running workload are scheduled?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_football_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What facilities and team strength work are available?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_football_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Position and phase; integrate contact/practice/games and team S&C; physical preparation, not contact coaching.
End-of-block review: Comparable familiar strength, speed or conditioning task plus workload tolerance.

### Basketball Performance — $119.99 / 12 weeks
- **Which position and role do you play?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_basketball_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What practices, games and jump/court workload are scheduled?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_basketball_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What team strength work do you already do?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_basketball_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Role and phase; count existing court, jump, braking and practice workloads.
End-of-block review: Comparable established task plus availability and training consistency.

### Soccer Performance — $119.99 / 12 weeks
- **Which position and role do you play?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_soccer_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What practices, matches and running/direction-change workload are scheduled?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_soccer_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What team strength work do you already do?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_soccer_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Position and match calendar; account for running, repeated efforts and direction changes.
End-of-block review: Comparable established physical task plus practice/match workload.

### Volleyball Performance — $119.99 / 12 weeks
- **Which position and role do you play?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_volleyball_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What practices, matches and jump workload are scheduled?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_volleyball_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What team strength work do you already do?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_volleyball_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Position and match calendar; count existing jumps, landing and strength work.
End-of-block review: Comparable familiar jump/strength task under consistent conditions.

### Wrestling Performance — $119.99 / 12 weeks
- **Which wrestling style and role do you train for?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_wrestling_1`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **What mat practices and competitions are scheduled?** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_wrestling_2`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.
- **Tell me about your usual strength and conditioning work, and anything that makes recovery difficult.** — PARAGRAPH_TEXT; required when shown. Internal key: `draft_wrestling_3`. Answer based on what you’ve already done. None or not sure is fine. Don’t do a new exercise test to answer.

Coach suitability: Mat workload, style and competition phase; no rapid weight-cutting or medical advice.
End-of-block review: Comparable familiar strength/conditioning task and recovery relative to mat sessions.

## Before sending a test checkout
- all: Review actual goal, training experience, facilities, scope, safety and contact; confirm service fits and exact offered total/terms; do not sell if free resource meets the need. The sample screening is not medical clearance.
- coaching: Review existing inquiry and full private intake BEFORE subscription checkout. Ask about goal, current routine, schedule/equipment, support preference, communication and nutrition coaching scope, any restrictions, capacity and agreed monthly plan. If existing inquiry is insufficient, use private follow-up with the exact coaching fields above; confirm reviewed intake separately. Do not ask about diagnoses or medical records.
- video: Before payment, confirm familiar movement, goal, suitable recording space, private submission method, pack size and the applicable terms. No new movement or maximum effort. No real footage in this test.

## Email copy — existing canonical templates, disabled
Use only after the template’s required evidence is met. Do not send real email during fictional tests; the existing owner-only test message is separately generated by Apps Script. Replace braces from verified private records, not guesses. The texts below are source copies, not effective commercial terms.

### Program and coaching

#### checkout_invitation
Subject: Your {program} request

Hey {first_name},

I’ve reviewed your request for {program}. Here’s your checkout link for the {duration} program ({quoted_total}):
{checkout_url}

Once your payment is confirmed, I’ll send you a few questions so I can build the program around your goals, schedule and equipment.

If anything has changed since you filled out the first form, reply before paying so I can review it.

Bryan | Train with BFit

Required evidence: eligible_reviewed_screen; verified_recipient; order_specific_checkout; accepted_quote.

#### payment_questionnaire
Subject: Next step for {program}

Hey {first_name},

Your payment for {program} is confirmed. The next step is to fill out your programming questionnaire:
{questionnaire_url}

Choose {program} and enter this order reference when asked: {order_reference}.

Your answers help me build the plan around what you’re trying to improve and what you can realistically do each week. I’ll review them before I start putting your program together.

Bryan | Train with BFit

Required evidence: verified_paid_current_order; verified_recipient; correct_form_version; reserved_notice.

#### intake_reminder
Subject: Still working on your {program} questionnaire?

Hey {first_name},

I’m checking in on your {program} questionnaire. If you haven’t finished it yet, you can use the link below when you’re ready:
{questionnaire_url}

Order reference: {order_reference}.

I need those answers before I can put your program together. If you’re stuck on a question, reply and I’ll help.

Bryan | Train with BFit

Required evidence: approved_reminder_policy; verified_paid_current_order; incomplete_intake; verified_recipient; no_opt_out; reserved_notice.

#### intake_clarification
Subject: A quick question about your {program} request

Hey {first_name},

Thanks for filling out the questionnaire. I need to clarify a few things before I can finish reviewing your request. Please use the private follow-up I’ve provided, or reply to arrange the next step.

I’ll hold off on programming until we’ve cleared that up.

Bryan | Train with BFit

Required evidence: manual_coach_review; verified_recipient; private_followup_ready.

#### delivery
Subject: Your {program} is ready

Hey {first_name},

Your {program} is ready. You can open your personal copy here:
{private_program_url}

Start with the instructions in the plan and follow the alternatives provided where needed. If something isn’t clear, reply and I’ll help you understand how to use it.

Bryan | Train with BFit

Required evidence: verified_payment_current; accepted_intake; coach_approved_program; verified_recipient; private_access_verified.

#### payment_exception
Subject: An update on your BFit order

Hey {first_name},

I’m reviewing the payment or order information for {program} before moving forward. There’s no need to submit another payment right now.

I’ll contact you about the next step once I’ve confirmed what happened. Please don’t send card or bank details by email.

Bryan | Train with BFit

Required evidence: manual_owner_review; verified_recipient.

#### coaching_acceptance
Subject: Getting started with BFit coaching

Hey {first_name},

I’ve reviewed your coaching intake. We’re ready to move forward with {program} at {quoted_total} per month, under the terms we agreed to.

Here’s your enrollment link:
{checkout_url}

Once payment is confirmed, I’ll send you the next steps for getting started.

Bryan | Train with BFit

Required evidence: manual_coaching_acceptance; verified_recipient; approved_recurring_quote; order_specific_checkout.

#### coaching_onboarding
Subject: Welcome to BFit coaching

Hey {first_name},

Your coaching payment is confirmed. I’ll use the information from your intake to set up your training and the check-in process we discussed.

I’ll send your private materials through the agreed delivery method. In the meantime, reply if anything has changed since your intake.

Bryan | Train with BFit

Required evidence: manual_coaching_acceptance; verified_initial_invoice; verified_recipient; coach_onboarding_ready.

### Video Reviews

#### acceptance
Subject: Your BFit video review request

Hey {first_name},

I’ve reviewed your request for {review_family}. Here’s the agreed pack: {pack_label}, {quoted_total}. Once payment is confirmed, I’ll send the private recording and submission instructions.

Bryan | Train with BFit

Required evidence: owner_scope_review; verified_recipient; accepted_quote; terms_and_privacy_approved.

#### submission
Subject: Send your video for review

Hey {first_name},

Your payment is confirmed. Send a clip of the familiar movement we discussed using this private method: {private_submission_instructions}. Let me know what you want help with. You don’t need to attempt a new exercise or maximum effort. I’ll let you know if a clearer angle is needed.

Bryan | Train with BFit

Required evidence: verified_current_payment; verified_recipient; private_submission_access_verified; approved_recording_instructions.

#### replacement
Subject: A clearer angle for your review

Hey {first_name},

I need a clearer view of the same movement before I can give useful feedback. Here’s what to change when recording: {recording_guidance}. Use the same private submission method. Under the agreed policy, this replacement doesn't use another review credit.

Bryan | Train with BFit

Required evidence: owner_review; same_movement; reserved_credit; verified_recipient; private_access_verified.

#### delivery
Subject: Your BFit video review is ready

Hey {first_name},

Here’s your private feedback: {private_review_url}. I’ve included what I noticed, the priorities I’d work on and a short written summary. If you have a question about this review, reply and I’ll clarify.

Bryan | Train with BFit

Required evidence: owner_approved_feedback; current_payment_and_identity_verified; verified_recipient; private_access_verified; reserved_credit; idempotent_delivery_record.

#### hold
Subject: An update on your BFit video review

Hey {first_name},

I’m reviewing something about your request before moving forward. You don’t need to submit another payment. I’ll let you know what the next step is.

Bryan | Train with BFit

Required evidence: owner_review; verified_recipient.

### Lifecycle

#### intake_reminder_day3
Subject: Your {program} questionnaire

Hey {first_name},

Just checking in on your {program} questionnaire. You can finish it here when you’re ready:
{questionnaire_url}

Order reference: {order_reference}. I’ll use your answers to build the plan around your schedule, goals and equipment. If you’re unsure what a question means, reply and I’ll help.

Bryan | Train with BFit

Required evidence: verified_current_payment; verified_recipient; incomplete_intake; approved_reminder_policy; reserved_notice; no_pending_reply; no_opt_out_or_delivery_concern.

#### intake_reminder_day7
Subject: Still need your {program} details?

Hey {first_name},

I’m still waiting on the details I need to put your {program} together. Here’s your questionnaire:
{questionnaire_url}

Order reference: {order_reference}. If your plans have changed or you need help with the form, reply so we can figure out the next step.

Bryan | Train with BFit

Required evidence: verified_current_payment; verified_recipient; incomplete_intake; approved_reminder_policy; reserved_notice; no_pending_reply; no_opt_out_or_delivery_concern.

#### completion_recognition
Subject: Nice work completing {program}

Hey {first_name},

You’ve completed {program}. Here’s your BFit completion certificate:
{private_certificate_url}

If you’d like to share how it went, you can fill out this optional feedback form:
{feedback_url}

Thanks for training with BFit.
Bryan

Required evidence: owner_verified_completion; verified_recipient; private_certificate_access_verified; reserved_notice.

#### coaching_offer
Subject: Want help with your next training goal?

Hey {first_name},

If you’d like ongoing help with your training, I have a completion offer for eligible customers: 25% off the first month of Individual Coaching. Premium is $149.25 for the first month, then $199/month; Elite is $374.25, then $499/month, with applicable tax included in the intended advertised totals, subject to the approved final quote and required tax disclosures. Coaching availability and suitability review still apply.

{approved_offer_details}
{coaching_inquiry_url}

Bryan | Train with BFit
{approved_postal_address}
{opt_out_instructions}

Required evidence: owner_approved_offer_terms; verified_completion; verified_recipient; appropriate_marketing_permission; unique_eligible_offer; approved_commercial_disclosures; reserved_notice.

#### unpaid_reminder_day3
Subject: A quick follow-up on your BFit request

Hey {first_name},

Just checking in on your {program} request. If you’re still interested or have a question about the next step, reply and I’ll help.

Bryan | Train with BFit

Required evidence: verified_current_unpaid_inquiry; current_eligibility; verified_recipient; approved_reminder_policy; no_pending_reply; no_opt_out_or_delivery_concern; reserved_notice.

#### unpaid_reminder_day7
Subject: Checking in on your BFit request

Hey {first_name},

I wanted to check in once more about your {program} request. If you’d like to pick it back up, reply whenever you’re ready.

Bryan | Train with BFit

Required evidence: verified_current_unpaid_inquiry; current_eligibility; verified_recipient; approved_reminder_policy; no_pending_reply; no_opt_out_or_delivery_concern; reserved_notice.

#### feedback_reminder
Subject: How did your BFit program go?

Hey {first_name},

If you’d like to tell me how your program went, here’s the optional feedback form: {feedback_url}

I’d like to know what worked for you and what I can make clearer. You don’t need to fill it out to receive your completion recognition or use BFit.

Bryan | Train with BFit

Required evidence: verified_delivered_order; optional_feedback_pending; confirmed_permission; verified_recipient; owner_approved_due_day; no_reply_or_opt_out; reserved_notice.

### Sample hold/feedback and owner-only test messages
Subject: BFit — sample request

Thanks for trying the sample. I’ll review the example information before sending any test checkout. No real order has been created.

Subject: BFit — sample request needs review

I need to review the request before moving forward. No payment invitation has been sent. If you have pain or are unsure what you’re feeling, stop the affected workout and get advice from a qualified healthcare professional before returning. If you have emergency symptoms, seek emergency help immediately.

Subject: BFit — website feedback

Thanks for looking through BFit. Was it clear what each service includes, how much it costs, and what happens after choosing a service? Where would you stop or have a question? Please leave out health and payment details.

## Work implementation notes
Reuse existing forms and records; the four original routes are not part of the new screen. For additional programs use family-level forms and one branch per program. Common questions precede the selector, route-specific fields lead to final safety; map stable actual item IDs. Google Forms branch stops, private responder access and exact response behavior must be tested. Coaching complete intake precedes subscription acceptance; onboarding after independent initial invoice review. Video details precede private submission; do not upload real footage. Confirm actual final terms/privacy, tax and scope before live writes. Do not open closed services or publish this pack as terms.

## Latest owner choices
Florida sole proprietor, inclusive advertised total preferred (tax treatment unresolved), manual acceptance by availability, all 36 prepared with individual approval, 12-month video credit preference pending lawful terms; no automatic expiry. See OWNER-DECISIONS.md. Do not publish these preferences as final terms. 
