import unittest
from normalize_docx_review_blocks import normalize_docx_review_blocks

def p(text): return {"text":text,"style":None,"numbering":None,"breaks":[]}
def c(text,**extra):
    value={"text":text,"paragraphs":[p(text)] if text else [],"span":"1","vertical_merge":None,"nested_table":False}
    value.update(extra); return value

class NormalizeDocxReviewBlocksTests(unittest.TestCase):
    def test_table_rows_map_to_review_fields_with_cell_provenance(self):
        doc={"kind":"docx","blocks":[{"index":2,"kind":"table","rows":[
            [c("Day"),c("Session"),c("Movement"),c("Sets"),c("Reps")],
            [c("Monday"),c("AM"),c("Back squat"),c("3"),c("5")]
        ]}]}
        result=normalize_docx_review_blocks(doc)
        row=result["blocks"][0]["rows"][0]
        self.assertEqual(result["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(row["fields"]["exercise"],"Back squat")
        self.assertEqual(row["fields"]["session"],"AM")
        self.assertEqual(row["sourceCells"][2]["column"],3)
        self.assertEqual(row["sourceCells"][2]["header"],"exercise")
        self.assertEqual(row["sourceCells"][2]["sourceBlock"],2)
        self.assertEqual(row["sourceCells"][2]["text"],"Back squat")

    def test_unknown_table_cell_is_preserved_and_held(self):
        doc={"kind":"docx","blocks":[{"index":0,"kind":"table","rows":[
            [c("Day"),c("Exercise"),c("Coach cue")],
            [c("Monday"),c("Squat"),c("Brace hard")]
        ]}]}
        result=normalize_docx_review_blocks(doc)
        self.assertEqual(result["disposition"],"HOLD")
        self.assertEqual(result["blocks"][0]["rows"][0]["sourceCells"][2]["text"],"Brace hard")

    def test_ambiguous_table_headers_are_not_guessed(self):
        doc={"kind":"docx","blocks":[{"index":0,"kind":"table","rows":[
            [c("Day"),c("Exercise")],[c("Monday"),c("Squat")],
            [c("Week"),c("Movement")],[c("1"),c("Lunge")]
        ]}]}
        result=normalize_docx_review_blocks(doc)
        self.assertEqual(result["blocks"][0]["disposition"],"HOLD")

    def test_complex_merged_or_nested_cells_require_review(self):
        doc={"kind":"docx","blocks":[{"index":0,"kind":"table","rows":[
            [c("Day"),c("Exercise")],
            [c("Monday"),c("Squat",span="2",nested_table=True)]
        ]}]}
        result=normalize_docx_review_blocks(doc)
        self.assertEqual(result["disposition"],"HOLD")
        self.assertTrue(result["blocks"][0]["rows"][0]["issues"])

    def test_paragraph_text_is_preserved_as_a_note_not_guessed_as_exercise(self):
        doc={"kind":"docx","blocks":[{"index":4,"kind":"paragraph","text":"Keep the warm-up easy","style":"Normal"}]}
        result=normalize_docx_review_blocks(doc)
        self.assertEqual(result["blocks"][0]["kind"],"paragraph-note")
        self.assertEqual(result["blocks"][0]["text"],"Keep the warm-up easy")

    def test_blank_table_rows_are_retained(self):
        doc={"kind":"docx","blocks":[{"index":0,"kind":"table","rows":[
            [c("Day"),c("Exercise")],[c("Monday"),c("Squat")],[c(""),c("")]
        ]}]}
        result=normalize_docx_review_blocks(doc)
        self.assertEqual(result["blocks"][0]["rows"][1]["disposition"],"BLANK_SOURCE_ROW")

    def test_no_native_authority(self):
        doc={"kind":"docx","blocks":[{"index":0,"kind":"paragraph","text":"Week 1"}]}
        self.assertEqual(normalize_docx_review_blocks(doc)["authority"],"none")


    def test_explicit_rest_day_table_does_not_require_exercise_column(self):
        doc={"kind":"docx","blocks":[{"index":0,"kind":"table","rows":[
            [c("Day"),c("Day Type"),c("Notes")],
            [c("Sunday"),c("rest"),c("Recovery")]
        ]}]}
        result=normalize_docx_review_blocks(doc)
        self.assertEqual(result["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(result["blocks"][0]["rows"][0]["fields"]["dayType"],"rest")

if __name__=="__main__": unittest.main()
