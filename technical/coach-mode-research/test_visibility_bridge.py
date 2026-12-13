import io
import unittest
import zipfile
from layout_inventory import inventory_xlsx, Hold, S, R


def book(body, state='visible'):
    stream = io.BytesIO()
    parts = {
        'xl/workbook.xml': f'<workbook xmlns="{S[1:-1]}" xmlns:r="{R[1:-1]}"><sheets><sheet name="Fixture" sheetId="1" state="{state}" r:id="r1"/></sheets></workbook>',
        'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
        'xl/worksheets/sheet1.xml': f'<worksheet xmlns="{S[1:-1]}">{body}</worksheet>',
    }
    with zipfile.ZipFile(stream, 'w') as z:
        for name, value in parts.items():
            z.writestr(name, value)
    return stream.getvalue()


class TestVisibilityBridge(unittest.TestCase):
    def sheet(self, body, state='visible'):
        return inventory_xlsx(book(body, state))['sheets'][0]

    def test_hidden_ranges_and_source_values(self):
        r = self.sheet('<cols><col min="2" max="4" hidden="1"/></cols><sheetData><row r="1" hidden="1"><c r="A1"><v>0</v></c></row><row r="2" hidden="true"><c r="B2"><f>1+1</f></c></row></sheetData>')
        self.assertEqual(r['visibility'], {'complete': True, 'rows': [[1, 2]], 'columns': [[2, 4]]})
        self.assertEqual([(c['address'], c['value'], c['kind']) for c in r['cells']], [('A1', '0', 'literal'), ('B2', None, 'formula')])

    def test_visible_empty_sheet(self):
        self.assertEqual(self.sheet('<sheetData/>')['visibility'], {'complete': True, 'rows': [], 'columns': []})

    def test_hidden_sheet_state_retained(self):
        self.assertEqual(self.sheet('<sheetData/>', 'veryHidden')['state'], 'veryHidden')

    def test_missing_row_index_is_unknown(self):
        self.assertFalse(self.sheet('<sheetData><row><c r="A1"><v>1</v></c></row></sheetData>')['visibility']['complete'])

    def test_conflicting_cell_row_is_unknown(self):
        self.assertFalse(self.sheet('<sheetData><row r="1"><c r="A2"><v>1</v></c></row></sheetData>')['visibility']['complete'])

    def test_overlapping_column_ranges_are_unknown(self):
        self.assertFalse(self.sheet('<cols><col min="1" max="3" hidden="1"/><col min="2" max="4" hidden="0"/></cols><sheetData/>')['visibility']['complete'])

    def test_default_hidden_rows_are_unknown(self):
        self.assertFalse(self.sheet('<sheetFormatPr zeroHeight="1"/><sheetData/>')['visibility']['complete'])

    def test_duplicate_rows_are_unknown(self):
        self.assertFalse(self.sheet('<sheetData><row r="1"/><row r="1"/></sheetData>')['visibility']['complete'])

    def test_unknown_sheet_state(self):
        self.assertFalse(self.sheet('<sheetData/>', 'unexpected')['visibility']['complete'])

    def test_duplicate_cell_still_held(self):
        with self.assertRaises(Hold):
            self.sheet('<sheetData><row r="1"><c r="A1"/><c r="A1"/></row></sheetData>')


if __name__ == '__main__':
    unittest.main()
