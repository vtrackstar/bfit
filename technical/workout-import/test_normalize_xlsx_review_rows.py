import unittest
from normalize_xlsx_review_rows import normalize_xlsx_sheet

def cell(address,value,kind="literal",formula=None):
    return {"address":address,"value":value,"kind":kind,"formula":formula}

def sheet(cells,**overrides):
    value={"name":"Training","state":"visible","visibility":{"complete":True,"rows":[],"columns":[]},"merges":[],"cells":cells}
    value.update(overrides)
    return value

class NormalizeXlsxReviewRowsTests(unittest.TestCase):
    def test_maps_vertical_table_and_retains_source_coordinates(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Week"),cell("B1","Day"),cell("C1","Session"),cell("D1","Movement"),cell("E1","Sets"),cell("F1","Reps"),cell("G1","Tempo"),
            cell("A2","1"),cell("B2","Monday"),cell("C2","AM"),cell("D2","Back squat"),cell("E2","3"),cell("F2","5"),cell("G2","3-1-X-0")
        ]))
        self.assertEqual(result["disposition"],"REVIEW_REQUIRED")
        row=result["rows"][0]
        self.assertEqual(row["fields"]["exercise"],"Back squat")
        self.assertEqual(row["fields"]["session"],"AM")
        self.assertEqual(row["fields"]["tempo"],"3-1-X-0")
        self.assertTrue(any(x["address"]=="D2" and x["raw"]=="Back squat" and x["column"]==4 and x["header"]=="exercise" for x in row["sourceCells"]))

    def test_blank_rows_and_hidden_rows_are_not_silently_dropped(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Movement"),cell("A2","Monday"),cell("B2","Squat"),
            cell("A4","Wednesday"),cell("B4","Run")
        ],visibility={"complete":True,"rows":[[3,3]],"columns":[]}))
        self.assertEqual([x["disposition"] for x in result["rows"]],["REVIEW_REQUIRED","HIDDEN_SOURCE_ROW","REVIEW_REQUIRED"])
        self.assertEqual(result["rows"][1]["sourceRow"],3)

    def test_unknown_column_value_is_preserved_and_held(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Exercise"),cell("C1","Coach cue"),
            cell("A2","Monday"),cell("B2","Squat"),cell("C2","Brace hard")
        ]))
        self.assertEqual(result["disposition"],"HOLD")
        self.assertEqual(result["rows"][0]["sourceCells"][2]["raw"],"Brace hard")
        self.assertEqual(result["rows"][0]["issues"][0]["code"],"UNMAPPED_COLUMN_VALUE")

    def test_formula_is_never_treated_as_a_literal_prescription(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Exercise"),cell("C1","Reps"),
            cell("A2","Monday"),cell("B2","Squat"),cell("C2","5","formula","2+3")
        ]))
        self.assertEqual(result["disposition"],"HOLD")
        self.assertNotIn("reps",result["rows"][0]["fields"])
        self.assertEqual(result["rows"][0]["issues"][0]["code"],"FORMULA_OR_ERROR_REQUIRES_REVIEW")

    def test_ambiguous_headers_hold_instead_of_guessing(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Exercise"),cell("A2","Monday"),cell("B2","Squat"),
            cell("A5","Week"),cell("B5","Movement"),cell("A6","1"),cell("B6","Lunge")
        ]))
        self.assertEqual(result["disposition"],"HOLD")
        self.assertEqual(result["reason"],"header-row-ambiguous-or-missing")

    def test_hidden_mapped_column_blocks_import(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Exercise"),cell("C1","Reps"),
            cell("A2","Monday"),cell("B2","Squat"),cell("C2","5")
        ],visibility={"complete":True,"rows":[],"columns":[[3,3]]}))
        self.assertEqual(result["reason"],"mapped-column-hidden")

    def test_merged_layout_requires_explicit_review(self):
        result=normalize_xlsx_sheet(sheet([cell("A1","Day"),cell("B1","Exercise")],merges=["A1:B1"]))
        self.assertEqual(result["reason"],"merged-layout-requires-review")

    def test_hidden_sheet_is_not_imported(self):
        result=normalize_xlsx_sheet(sheet([],state="hidden"))
        self.assertEqual(result["reason"],"sheet-not-visible")

    def test_explicit_rest_day_can_be_reviewed_without_exercise(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Day Type"),cell("C1","Notes"),
            cell("A2","Sunday"),cell("B2","rest"),cell("C2","Recovery")
        ]))
        self.assertEqual(result["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(result["rows"][0]["fields"]["dayType"],"rest")

    def test_no_native_authority_or_execution_claim(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Day"),cell("B1","Exercise"),cell("A2","Monday"),cell("B2","Squat")
        ]))
        self.assertEqual(result["authority"],"none")
        self.assertEqual(result["rows"][0]["disposition"],"REVIEW_REQUIRED")


    def test_merged_title_band_above_header_does_not_block_table(self):
        result=normalize_xlsx_sheet(sheet([
            cell("A1","Training plan"),cell("A2","Day"),cell("B2","Exercise"),
            cell("A3","Monday"),cell("B3","Squat")
        ],merges=["A1:B1"]))
        self.assertEqual(result["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(result["sheetName"],"Training")
        self.assertEqual(result["rows"][0]["fields"]["exercise"],"Squat")

    def test_flat_workout_table_requires_and_accepts_explicit_session_label(self):
        source=sheet([
            cell("A1","Exercise"),cell("B1","Sets"),cell("C1","Reps"),
            cell("A2","Back squat"),cell("B2","3"),cell("C2","5")
        ])
        held=normalize_xlsx_sheet(source)
        self.assertEqual(held["disposition"],"HOLD")
        accepted=normalize_xlsx_sheet(source,default_session_label="Full Body A")
        self.assertEqual(accepted["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(accepted["rows"][0]["fields"]["exercise"],"Back squat")

if __name__=="__main__":
    unittest.main()
