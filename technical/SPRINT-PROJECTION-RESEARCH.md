# Sprint and Track Performance Projections — Research Brief

**Status:** research synthesis and design guidance; not a validated BFit prediction model  
**Prepared:** 2026-12-15  
**Scope:** coach-facing performance conversions and projections connected to the sprint-analysis dashboard

## Executive conclusion

BFit should support performance relationships as a first-class analysis capability, but should not ship universal conversion constants as facts. A projection must be visibly separate from an observed result and must carry its protocol, evidence tier, sample size, validation error, bias and uncertainty.

The two initial coach hypotheses are:
1. A solo 600m time can inform an 800m performance estimate (the coach's working heuristic is approximately 1.32 × 600m time).
2. A six-step/short-approach long jump can inform a full-approach long-jump estimate (the coach's working hypothesis is approximately 90%).

Neither factor is adopted as a BFit rule. The 600m relationship appears context-sensitive, and short-approach jumping is not necessarily a scaled replica of a full approach.

## Research trio

### 1. Sports-science evidence

**600m and 800m**
- *Energetics in Middle-Distance Running* (2004) examined 600m testing and subsequent 800m performance. The paper reports a strong pooled association but materially different subgroup results; the 600m test gave only a rough prediction overall and was more accurate in one subgroup than another. This is a warning against a universal multiplier.  
  Source: https://www.jstage.jst.go.jp/article/jjphysiol/54/2/54_2_125/_pdf
- *Determinants of Performance in Paced and Maximal 800-m Running Time Trials* (2021) found that maximal sprint speed and velocity at VO2peak together explained meaningful variation in 800m performance in a small trained-male sample. This supports a multi-input profile rather than relying only on one test.  
  Source: https://pubmed.ncbi.nlm.nih.gov/34310491/
- *Prediction and Quantification of Individual Athletic Performance of Runners* (2016) models athlete-specific performance profiles and reports nonlinear relationships across event distances. It supports individual profiles and cautions against assuming one simple linear conversion fits all runners.  
  Source: https://pmc.ncbi.nlm.nih.gov/articles/PMC4919094/
- A World Athletics coaching/science article describes an individualized method for predicting performances within an athlete's range of competency. It explicitly cautions against using the method outside that range.  
  Source: https://worldathletics.org/download/downloadnsa?filename=443fa591-480c-47b3-91f0-9d0f834409f6.pdf&urlslug=an-objective-and-individualised-method-of-pre

**Short-approach and full-approach long jump**
- Béres et al. (2014), *Prediction of jumping distance using a short approach model*, studied eight male jumpers using short approaches of 6, 8, 10 and 12 strides plus full-approach competition results. Individual second-order polynomial relationships were used to estimate full-approach performance, and the group means of predicted and actual competition distances were close. This is promising but is a very small sample and is not evidence for a fixed 90% rule.  
  Source: https://hrcak.srce.hr/en/123729
- Shin, Allen and Brice (2016), *Kinematic Relevance of Short Approach Jumps as a Training Tool for Competition Long Jumping*, compared short- and full-approach jumping and found differences in approach-step characteristics and horizontal velocity. Short approaches can be useful training tools without directly replicating full-approach mechanics.  
  Source: https://ojs.ub.uni-konstanz.de/cpa/article/view/6954

### 2. Existing tools and competitor patterns

- Athletics Utils provides pace/speed tools and World Athletics scoring-table equivalencies. Its scoring equivalence is a standardized points comparison, not an individualized forecast of what an athlete will achieve.  
  Source: https://www.athleticsutils.com/
- AgonCalc exposes race-time prediction using a Riegel-style power law and documents its formulas and limits. This is a useful model-transparency pattern, but generic race-distance formulas should not be confused with an event-specific 600m-to-800m validation.  
  Source: https://www.agoncalc.it/en/sport/atletica/
- Existing coaching calculators commonly return a single conversion or target. BFit can differentiate by showing the observed input, estimate range, evidence tier, comparable sample size, validation error, and the underlying paired observations.

### 3. Coach and athlete field experience (skeptical review)

- LetsRun discussions show coaches using different 600m-to-800m heuristics and workouts as indicators. One thread describes a 1.41 multiplier; another coach questions the 600m as a strong predictor while still valuing it as 800m preparation. These are anecdotes, not controlled validation, and the spread between heuristics is precisely why BFit should not adopt a forum formula as a default.  
  Sources: https://www.letsrun.com/forum/flat_read.php?thread=1483536 and https://www.letsrun.com/forum/flat_read.php?thread=8171483
- Long-jump coaching material commonly uses short approaches to teach and assess approach rhythm, takeoff and landing. A short-approach mark should therefore be stored with its training purpose and execution context, not treated as a competition mark by default.  
  Source: https://embed-rech-01.dialog.cm/renaissancepublishing/docs/techaug_web

## BFit product implications

### Projection card contract

Each projection should display:
- **Observed input:** event/test, result, date, units, timing source and protocol version.
- **Estimated outcome:** point estimate only when justified, plus a prediction range.
- **Evidence tier:** Coach heuristic / Exploratory / Locally calibrated / Externally validated.
- **Calibration context:** athlete/event group, population, approach length or pacing, surface, wind if relevant, timing system, sample size and date range.
- **Model diagnostics:** mean absolute error, bias (over- or under-prediction), prediction interval coverage where sample size permits, and comparison with a simple baseline.
- **Limitations:** what contexts or athlete profiles are outside the validated range.
- **Traceability:** model version, source observations and last-reviewed date.

### Initial projection candidates

| Relationship | Initial model candidate | Critical controls |
|---|---|---|
| 600m → 800m | Start with transparent coach-specified heuristic as a comparison baseline; then athlete-specific and cohort regression if paired data supports it | Solo time trial vs race, pacing, surface, timing method, athlete level, sex/age group only where authorized and sample-supported, season/training phase |
| Short approach → full approach LJ | Athlete-specific curve across multiple approach lengths; consider polynomial or monotonic/nonlinear fit only when enough repeated observations exist | Define steps vs strides precisely, approach length, takeoff-board accuracy, legal/foul status, approach velocity, wind, surface, technical execution |
| Split → finish estimate | Use only valid splits from a known distance and protocol; compare against prior matched efforts | Split distance/order, pacing, timing precision, race vs training, missing splits |
| Athlete history → next performance | Athlete-specific trend with conservative prediction interval | Repeated comparable protocols, training interruptions, sample size, recency, outliers |

### Validation workflow

1. Collect paired source-test and target-outcome observations with stable athlete IDs and protocol metadata.
2. Keep athletes separated between training and validation sets. Do not leak an athlete's repeated efforts across both sets.
3. Establish a transparent baseline (coach heuristic, athlete's recent matched result, or group median).
4. Compare candidate models using held-out athlete/session data. Report MAE and bias, not correlation alone.
5. Show prediction ranges and suppress confident-looking outputs when sample size is inadequate or the athlete/context is outside the calibration domain.
6. Revalidate when protocol, timing equipment, surface, population or event context changes.
7. Keep estimates advisory; never convert them automatically into readiness diagnoses, injury-risk claims, rankings or training prescriptions.

## Data collection priority for the coach pilot

For the first useful pilot, request a minimized, authorized historical export with:
- stable pseudonymous athlete ID;
- event/test name and exact protocol definition;
- date, session and rep;
- measured distance and time/mark;
- split observations where applicable;
- timing method/device and surface;
- approach length expressed in both step count and the coach's definition of a stride for jumps;
- race vs solo test, pacing instructions and relevant wind/context;
- paired target result (e.g., later 800m race or full-approach LJ) with date and conditions.

Start with 600m/800m and short/full approach long jump as separate model families. Do not pool them into a generic “conversion engine.”


## Priority reframing: training-to-performance analysis

The coach's primary use case is broader than converting one test into another. The central workflow is to connect **practice outputs, repeated workout performance and competition outcomes**. Fly 10m conversion is one useful example within that larger system.

### Core questions the dashboard should answer

1. **Workout repeatability:** When the same workout or a comparable session is repeated, are times, distances, splits, rep-to-rep consistency or technical outputs changing?
2. **Practice-to-race transfer:** Which practice tests and workout features are associated with later race performance, and over what time window?
3. **Training response:** Does an athlete's performance in a repeated session change across a training phase, and does the change persist in subsequent sessions?
4. **Individual response:** Do athletes with similar practice results translate them into competition results differently?
5. **Context:** Were the sessions genuinely comparable in volume, intensity, recovery, surface, timing method, weather, workout order and training phase?

### Initial analysis families

| Family | Example | What BFit should show |
|---|---|---|
| Repeated workout tracking | 6 × 30m, 4 × 150m, repeated 300m sessions | Each rep, best/mean, drop-off, spread, rest and session-to-session trend |
| Maximum-velocity marker | Flying 10m | Fly-zone distance, run-in distance, timing gates/device, best and mean, wind/surface, comparison over time |
| Acceleration | 10m/20m/30m from standing or blocks | Start type, split profile, acceleration segment and comparable historical efforts |
| Speed endurance / special endurance | 120m/150m/200m/300m/600m reps | Rep pattern, recovery, pace distribution and within-session maintenance |
| Race outcome | 100m/200m/400m/800m race | Official/hand-timed status, wind where relevant, splits, meet/date and race context |
| Field-event bridge | 6-step/short-approach and full-approach LJ | Approach length, takeoff/board context, wind, foul/legal status and paired attempts |

### Repeated-workout comparison rules

A workout name alone is not enough to define comparability. Store a structured workout prescription and a performed-session record separately.

**Prescription fields:** workout/template ID and version; phase/microcycle; exercise or event; target rep count; target distance; target intensity or target time range; prescribed rest; order within session; surface; start type; and coaching notes.

**Performed-session fields:** athlete ID; date/session ID; actual rep count and distances; each rep time/mark; actual rest where recorded; timing source/device; surface and conditions; modifications; completion status; and source/provenance.

The dashboard should distinguish:
- exact repeat (same prescription version and materially same context);
- comparable variation (coach-approved equivalence with differences shown);
- not comparable (different stimulus or missing critical context).

Do not silently compare, for example, 6 × 30m with 4 × 30m, a flying 10m with a standing 10m, or 150m reps with different recovery and call it the same workout.

### Practice-to-race relationship model

Use a dated athlete timeline with separate training and competition observations. Candidate features can include:
- best and mean rep performance;
- rep-to-rep variability and late-rep maintenance;
- flying-zone speed and acceleration splits;
- session volume and density (work:rest);
- recent exposure/frequency to the stimulus;
- time between the practice observation and target race;
- phase and race context.

Start with descriptive paired views and transparent baselines. Only introduce regression or machine-learning projections after there are enough repeated, paired athlete histories. Validate by holding out athletes and/or later time periods; report error and bias. A high correlation alone does not establish useful prediction or that the workout caused the race result.

### Fly 10m conversion

Treat a flying 10m as a maximum-velocity indicator, not a universal 100m/200m conversion. The measured time depends on the fly-zone definition, run-in, gate placement, timing system, surface, wind and athlete's ability to reach and maintain maximum velocity. Store the protocol explicitly and compare only matching or deliberately calibrated protocols.

Potential dashboard views:
- flying 10m time and calculated velocity (10m ÷ time);
- historical trend for the athlete;
- relationship to 30m/60m/100m performance;
- practice-to-race lag and paired observations;
- uncertainty and sample size for any conversion.

A velocity calculation is a direct unit conversion; a race prediction is a separate empirical model and must be validated.

### Recommended dashboard navigation

1. **Athlete overview:** season timeline, recent tests, workouts, races and trends.
2. **Workout analysis:** choose a workout template, compare repeated sessions, inspect rep-level data and deviations from prescription.
3. **Speed profile:** acceleration, flying sprint and maximum-velocity indicators.
4. **Practice → competition:** view paired training markers and subsequent race outcomes with time windows and context.
5. **Projections:** optional estimates with visible evidence tier, prediction interval, model version and calibration population.

This order puts the coach's day-to-day question first. The projection page becomes a layer on top of sound tracking and comparable observations, not the center of the product.

## Important scope boundary

This brief informs the private sprint-analysis prototype and its roadmap only. It does not mean projection code is implemented, that any heuristic is validated, or that real athlete data should be uploaded. The existing prototype remains an in-memory CSV preview/analysis tool. Real athlete data requires an approved, authenticated coach workspace, tenant isolation, retention/deletion policy and authorized sample data.
