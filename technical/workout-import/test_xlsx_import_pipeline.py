import io
import unittest
import zipfile

from xlsx_content_extractor import extract_xlsx
from normalize_xlsx_review_rows import normalize_xlsx_sheet

WORKBOOK="""<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Strength" sheetId="1" r:id="rId1"/></sheets></workbook>"""
RELS="""<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="worksheet"/></Relationships>"""

def make_xlsx(sheet_xml):
    stream=io.BytesIO()
    with zipfile.ZipFile(stream,"w",zipfile.ZIP_DEFLATED) as z:
        z.writestr("xl/workbook.xml",WORKBOOK)
        z.writestr("xl/_rels/workbook.xml.rels",RELS)
        z.writestr("xl/worksheets/sheet1.xml",sheet_xml)
    stream.seek(0)
    return stream

class XlsxImportPipelineTests(unittest.TestCase):
    def test_real_xlsx_bytes_extract_and_normalize_to_review_rows(self):
        xml="""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>Day</t></is></c><c r="B1" t="inlineStr"><is><t>Session</t></is></c><c r="C1" t="inlineStr"><is><t>Movement</t></is></c><c r="D1" t="inlineStr"><is><t>Sets</t></is></c><c r="E1" t="inlineStr"><is><t>Reps</t></is></c></row>
        <row r="2"><c r="A2" t="inlineStr"><is><t>Monday</t></is></c><c r="B2" t="inlineStr"><is><t>AM</t></is></c><c r="C2" t="inlineStr"><is><t>Back squat</t></is></c><c r="D2"><v>3</v></c><c r="E2"><v>5</v></c></row>
        </sheetData></worksheet>"""
        extracted=extract_xlsx(make_xlsx(xml))
        normalized=normalize_xlsx_sheet(extracted["sheets"][0])
        self.assertEqual(normalized["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(normalized["sheetName"],"Strength")
        self.assertEqual(normalized["rows"][0]["fields"]["exercise"],"Back squat")
        self.assertEqual(normalized["rows"][0]["fields"]["sets"],"3")
        self.assertEqual(normalized["rows"][0]["sourceCells"][2]["address"],"C2")

    def test_real_xlsx_formula_cell_is_held_not_used_as_a_prescription(self):
        xml="""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>Day</t></is></c><c r="B1" t="inlineStr"><is><t>Exercise</t></is></c><c r="C1" t="inlineStr"><is><t>Reps</t></is></c></row>
        <row r="2"><c r="A2" t="inlineStr"><is><t>Monday</t></is></c><c r="B2" t="inlineStr"><is><t>Squat</t></is></c><c r="C2"><f>2+3</f><v>5</v></c></row>
        </sheetData></worksheet>"""
        normalized=normalize_xlsx_sheet(extract_xlsx(make_xlsx(xml))["sheets"][0])
        self.assertEqual(normalized["disposition"],"HOLD")
        self.assertNotIn("reps",normalized["rows"][0]["fields"])

    def test_real_xlsx_title_merge_above_table_is_retained(self):
        xml="""<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>
        <row r="1"><c r="A1" t="inlineStr"><is><t>Strength plan</t></is></c></row>
        <row r="2"><c r="A2" t="inlineStr"><is><t>Day</t></is></c><c r="B2" t="inlineStr"><is><t>Exercise</t></is></c></row>
        <row r="3"><c r="A3" t="inlineStr"><is><t>Monday</t></is></c><c r="B3" t="inlineStr"><is><t>Squat</t></is></c></row>
        </sheetData><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells></worksheet>"""
        normalized=normalize_xlsx_sheet(extract_xlsx(make_xlsx(xml))["sheets"][0])
        self.assertEqual(normalized["disposition"],"REVIEW_REQUIRED")
        self.assertEqual(normalized["rows"][0]["fields"]["exercise"],"Squat")

if __name__=="__main__": unittest.main()
