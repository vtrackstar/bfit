# Popeyes and Wingstop source review — 2026-12-11
PR139 / ECAS N-R2. Prior exact head 1db15dab7eefae09a53b059639540ec566bb5495: nutrition 48830230765, backend 48830230767, technical 48830230771, coaching 48830230814 succeeded; site 48830230911 in progress at initial read. Latest exact-head results pending. Original FAST_FOOD_UPDATED workbook read using artifact_tool, Fast Food Bank B6:J131. No workbook changes or personal data copied.

## Popeyes
Manufacturer-hosted https://plk-use1-prod.sites.rbictg.com/nutrition/PLK_Nutrition.pdf retrieved December 11. Search index has stale January 2026 and February 2023 labels, but actual PDF title/footer and rendered page 1 both show November 2026. Use actual edition, not indexed date. Rows 86–93: two exact four-value matches (both sandwiches); six differences:
| Historical row | Item | Historical kcal/fat/carbs/protein | November 2026 listed |
|---|---|---|---|
|86|Biscuit|210/13/20/3|230/14/24/3|
|87|Regular fries|270/14/35/4|270/15/31/3|
|88|3 tenders|445/21/29/38|390/19/25/35|
|89|5 tenders|740/35/48/63|650/32/41/58|
|91|Regular mashed potatoes/gravy|110/4/18/3|110/6/13/3|
|92|Regular red beans/rice|250/16/22/8|260/16/29/7|
Tenders compared to classic or spicy, not blackened; historical exact configuration unspecified. No assertion that historical values were wrong at time of use. Eight held candidates with listed portion, six nutrients and historical values.

## Wingstop
Retrieved manufacturer-hosted https://s3.amazonaws.com/wingstop.com/assets/static/WSR18-0009-Corporate-NutritionalGuide-JumboWings-HR_OFFICAL.pdf and visually checked pages 1–3. Undated four-page guide; do not infer publication date from URL or claim newest. Five direct matches: mango habanero chicken sandwich, regular fried corn, regular Louisiana Voodoo fries, ranch dip, regular seasoned fries. Three exact count-scaled matches: row 12 classic mango habanero 5 wings (5 x 100 kcal, 5 x 5 g fat, 5 x 4 g carbs, 5 x 10 g protein); row 125 boneless mango habanero 5 pieces (5 x 90/4.5/9/4); row 131 mango habanero tenders 3 pieces (3 x 170/7/17/10). Store per-piece source-native serving and explicit historical multiplier for these three, not rounded aggregate as manufacturer direct label. Remaining five use native listed order. Record listed fiber including zero as chart values (not independently verified). Older alternate manufacturer-hosted HR.pdf (without _OFFICAL) also retrieved, differs for regular fries and ranch and other sides; do not silently pick an edition for public release, confirm actual current linked guide and applicability first. Current Wingstop nutrition webpage https://www.wingstop.com/nutrition has no readable lines in this environment. All eight candidates held.

## Remaining source blockers
Raising Cane's official page https://www.raisingcanes.com/allergens/ embeds August 2026 chart in viewer. Original document https://raisingcanes.cdn.prismic.io/raisingcanes/IxTKraMRo_HyNWx2_Allergen%26NutritionalInformation_ALL_DIGITAL_8.26.pdf returned inaccessible; no rendered page or direct complete tuple, no candidate added. Do not substitute third-party summaries. Burger King official support (updated March 17 2026) points to US Nutrition Explorer https://help.bk.com/hc/en-us/articles/36913083446935-Where-can-I-view-the-nutrition-and-allergen-information-for-Burger-King-menu-items ; verify current recipe before old chart comparison. USDA bulk acquisition unresolved.

## Cumulative and tests
76/292 historical rows assessed: 72 direct manufacturer comparisons, 3 count-scaled Wingstop comparisons, 1 Waffle House composite. 60 exact direct, 12 differing direct, 3 exact scaled, 1 differing composite = 63 exact / 13 differences overall. 76/126 restaurant rows assessed (50 remaining), 166 nonrestaurant still pending; six Subway preliminary flags and earlier partial calorie checks excluded. 77 held candidates, none published. Updated count and paging regressions, eight Popeyes source comparisons (2 exact), eight Wingstop tests with explicit per-piece scaling and incompatible-unit refusal. Latest exact-head CI pending. No paid service, live changes, public catalog admission or source workbook edits; source rights/current applicability and final ECAS still required.
