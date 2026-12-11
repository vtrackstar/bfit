# Historical food reconciliation — 2026-12-11
PR139 / existing ECAS N-R2, not a new tracker. Original workbooks read using artifact_tool, no modifications. Only public-food comparison facts and aggregate findings recorded here; no personal favorites, custom-order notes, diary records or unrelated sheets copied.

## Exact workbook evidence
- FAST_FOOD_UPDATED workbook SHA256 99619ae00307e972f2639efa0d39f487eab78be8e89ed4cf015e2057806ad639.
- GOOGLE_SHEETS_CHECKIN_AUDITED workbook SHA256 7c5aaa98e68cc56bfac29b80e866892fb6fc11924c9258b1bc773eb48ee19905.
- Food Database A3:F294: 292 rows, identical across workbooks, numeric amount + four macros on every row. 288 normalized names. Header mixes g/mL/qty; source basis is not recoverable merely from numerical amount.
- Fast Food Bank B6:J131: 126 rows, identical across workbooks (excluding favorite column A and personal notes K), 14 brands, 126 HTTPS source links, not all current or verified. All 126 exact normalized food names present in general bank with identical amount and four macro values. They are overlapping copies, not 126 additional independent foods.
- Four exact duplicate-name/value groups in Food Database: pear rows 112/113; pomegranate 119/120; strawberries 148/149; sweet potatoes 153/168. 166 nonrestaurant rows / 162 distinct normalized names. Propose one review candidate per identical pair, retain both source row locators and original history; no merge or deletion performed, preparation/unit/source still unresolved.
- Restaurant serving units varied (29 sandwich, 26 serving, 20 order, other units including whole pizza, pieces and g); no conversion from names to grams without evidence. No inferred quantity semantics. Do not publish personal custom-order data.

## Source comparison and correction evidence
Read rendered page 2 of official Chipotle PDF https://www.chipotle.com/content/dam/chipotle/menu/nutrition/US-Nutrition-Facts-Paper-Menu-3-2025.pdf footer OCT-2024-US-CK, Dec 11. Manufacturer notes variation and recommends current online nutrition information. This is dated source comparison, not proof of current location availability or redistribution rights.

| Historical Fast Food Bank row | Food Database row | Held candidate ID | Four macro comparison |
|---:|---:|---|---|
| 36 | 198 | chipotle-barbacoa | exact |
| 37 | 199 | chipotle-black-beans | fat 2 g vs chart 1.5 g |
| 38 | 200 | chipotle-brown-rice | exact |
| 39 | 201 | chipotle-carnitas | exact |
| 40 | 202 | chipotle-cheese | exact |
| 41 | 203 | chipotle-chicken | exact |
| 42 | 204 | chipotle-chips-regular | exact, interpreted as regular order; label must retain 4 oz and not imply large order |
| 43 | 205 | chipotle-fajita-vegetables | exact |
| 44 | 206 | chipotle-flour-tortilla-burrito | exact, one burrito tortilla |
| 45 | 207 | chipotle-tomato-salsa | exact |
| 46 | 208 | chipotle-guacamole | exact, topping/side |
| 47 | 209 | chipotle-pinto-beans | fat 1 g vs chart 1.5 g |
| 48 | 210 | chipotle-corn-salsa | fat 1 g vs chart 1.5 g |
| 49 | 211 | chipotle-sour-cream | exact |
| 50 | 212 | chipotle-steak | exact |
| 51 | 213 | chipotle-white-rice | exact |

13 exact four-value matches, 3 differences in fat, all listed historical amounts are 1 in restaurant-native units. No claim that these differences are errors in historical context; retain old snapshots, stage chart values separately. Prior 15 source candidates included sofritas, not present in these original 16 Chipotle rows. Add 2 held candidates (regular chips and burrito tortilla), now 18 total: 17 Chipotle + one archived USDA raw banana. Banana historical row 12 has amount 105, 105 kcal, 0.4 fat, 27 carbs, 1.3 protein; unit not stated. Archived FDC 173944 candidate per 100 g has 89 kcal; do not map or rescale old row until basis and exact food identity established. 16 of 292 original rows have dated manufacturer comparison, not release approval. Remaining 276 historical rows (110 other restaurant rows, 166 nonrestaurant) need individual source review; duplicate pairs not counted as source-verified. No actual new USDA dataset acquired.

## Prior verification and next actions
Exact preceding head a34cfd26591029909c9b776dc9052ef2e9b2431b: all five workflows success (nutrition 48823307077, technical 48823307276, coaching 48823307240, backend 48823307065, site 48823307142). Full nutrition rehearsal passed Chromium 320/390/768/1366, 5 atomic diary/library checks passed; diagnostic 13 assets 95,700 raw bytes / 30,420 gzip estimate. New source candidate/tests commit results pending. PR94 merged, PR112/128 still open; no integration permission inferred. Continue official source comparisons by brand and reviewed USDA acquisition, no live record admission, source rights/current applicability and exact basis gates retained. No private source workbook copy or live app change, no added costs.
