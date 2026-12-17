import io
import unittest
import zipfile

from xlsx_content_extractor import extract_xlsx, XlsxImportError

WORKBOOK = """<?xml version="1.0" encoding="UTF-8"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
 <sheets><sheet name="Training" sheetId="1" r:id="rId1"/>
 <sheet name="Hidden" sheetId="2" state="hidden" r:id="rId2"/></sheets>
</workbook>"""
RELS = """<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Id="rId1" Target="worksheets/sheet1.xml" Type="worksheet"/>
 <Relationship Id="rId2" Target="worksheets/sheet2.xml" Type="worksheet"/>
</Relationships>"""
SHARED = """<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
 <si><t>Date</t></si><si><t>Session</t></si><si><t>Movement</t></si>
 <si><t>Sets</t></si><si><t>Reps</t></si><si><t>Back squat</t></si>
</sst>"""
SHEET1 = """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
 <cols><col min="6" max="6" hidden="1"/></cols>
 <sheetData>
  <row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c>
   <c r="C1" t="s"><v>2</v></c><c r="D1" t="s"><v>3</v></c><c r="E1" t="s"><v>4</v></c></row>
  <row r="2"><c r="A2" t="inlineStr"><is><t>2027-01-04</t></is></c>
   <c r="B2" t="inlineStr"><is><t>AM</t></is></c><c r="C2" t="s"><v>5</v></c>
   <c r="D2"><v>3</v></c><c r="E2"><f>2+3</f><v>5</v></c></row>
  <row r="3" hidden="1"><c r="A3" t="inlineStr"><is><t>hidden</t></is></c></row>
 </sheetData><mergeCells count="1"><mergeCell ref="A1:B1"/></mergeCells>
</worksheet>"""
SHEET2 = """<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>"""


def workbook_bytes(extra=None):
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, "w", zipfile.ZIP_DEFLATED) as z:
        for name, value in {
            "xl/workbook.xml": WORKBOOK,
            "xl/_rels/workbook.xml.rels": RELS,
            "xl/sharedStrings.xml": SHARED,
            "xl/worksheets/sheet1.xml": SHEET1,
            "xl/worksheets/sheet2.xml": SHEET2,
        }.items():
            z.writestr(name, value)
        for name, value in (extra or {}).items():
            z.writestr(name, value)
    stream.seek(0)
    return stream


class XlsxExtractionTests(unittest.TestCase):
    def test_extracts_real_cell_content_and_coordinates(self):
        result = extract_xlsx(workbook_bytes())
        sheet = result["sheets"][0]
        cells = {c["address"]: c for c in sheet["cells"]}
        self.assertEqual(cells["C2"]["value"], "Back squat")
        self.assertEqual(cells["D2"]["value"], "3")
        self.assertEqual(cells["E2"]["kind"], "formula")
        self.assertEqual(cells["E2"]["formula"], "2+3")
        self.assertEqual(cells["E2"]["value"], "5")
        self.assertEqual(set(cells["A1"]), {"address", "kind", "type", "value", "formula"})

    def test_preserves_sheet_order_visibility_hidden_rows_columns_and_merges(self):
        result = extract_xlsx(workbook_bytes())
        self.assertEqual([s["name"] for s in result["sheets"]], ["Training", "Hidden"])
        self.assertEqual(result["sheets"][1]["state"], "hidden")
        self.assertEqual(result["sheets"][0]["visibility"]["rows"], [[3, 3]])
        self.assertEqual(result["sheets"][0]["visibility"]["columns"], [[6, 6]])
        self.assertEqual(result["sheets"][0]["merges"], ["A1:B1"])

    def test_formula_is_not_executed_and_metadata_is_explicit(self):
        result = extract_xlsx(workbook_bytes())
        formula = next(c for c in result["sheets"][0]["cells"] if c["address"] == "E2")
        self.assertEqual(formula["value"], "5")
        self.assertEqual(result["metadata"]["formula_policy"], "cached-values-only; formulas-not-executed")
        self.assertFalse(result["metadata"]["macros_executed"])

    def test_external_parts_are_counted_not_followed(self):
        result = extract_xlsx(workbook_bytes({"xl/externalLinks/externalLink1.xml": "<externalLink/>"}))
        self.assertEqual(result["external_parts"], 1)
        self.assertEqual(result["authority"], "none")


    def test_external_relationships_are_counted_without_following(self):
        rels = RELS.replace(
            "</Relationships>",
            '<Relationship Id="external1" Target="https://example.invalid/book.xlsx" TargetMode="External" Type="externalLink"/></Relationships>',
        )
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as z:
            for name, value in {
                "xl/workbook.xml": WORKBOOK,
                "xl/_rels/workbook.xml.rels": rels,
                "xl/sharedStrings.xml": SHARED,
                "xl/worksheets/sheet1.xml": SHEET1,
                "xl/worksheets/sheet2.xml": SHEET2,
            }.items():
                z.writestr(name, value)
        stream.seek(0)
        result = extract_xlsx(stream)
        self.assertEqual(result["external_parts"], 1)
        self.assertEqual(result["authority"], "none")

    def test_unsafe_relationship_target_is_rejected(self):
        bad = RELS.replace("worksheets/sheet1.xml", "../../outside.xml")
        stream = workbook_bytes()
        # Rebuild with the unsafe relationship.
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as z:
            z.writestr("xl/workbook.xml", WORKBOOK)
            z.writestr("xl/_rels/workbook.xml.rels", bad)
            z.writestr("xl/worksheets/sheet2.xml", SHEET2)
        stream.seek(0)
        with self.assertRaises(XlsxImportError):
            extract_xlsx(stream)

    def test_duplicate_cell_coordinate_is_rejected(self):
        duplicate = SHEET1.replace("</row>", '<c r="A1"><v>9</v></c></row>', 1)
        stream = io.BytesIO()
        with zipfile.ZipFile(stream, "w") as z:
            for name, value in {
                "xl/workbook.xml": WORKBOOK, "xl/_rels/workbook.xml.rels": RELS,
                "xl/sharedStrings.xml": SHARED, "xl/worksheets/sheet1.xml": duplicate,
                "xl/worksheets/sheet2.xml": SHEET2,
            }.items():
                z.writestr(name, value)
        stream.seek(0)
        with self.assertRaises(XlsxImportError):
            extract_xlsx(stream)


if __name__ == "__main__":
    unittest.main()
