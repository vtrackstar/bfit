"""Fictional literal-grid boundary checks; no original or customer workbook required."""
import io
import unittest
import zipfile
from xml.etree import ElementTree as ET
from native_workbook_grid import read_grid, Hold, S, R, P, WIDTHS


def package():
    parts = {}
    w = ET.Element(S+'workbook')
    sheets = ET.SubElement(w,S+'sheets')
    rels = ET.Element(P+'Relationships')
    for i,(name,width) in enumerate(WIDTHS.items(),1):
        rid = 'rId'+str(i)
        ET.SubElement(sheets,S+'sheet',{'name':name,R+'id':rid})
        ET.SubElement(rels,P+'Relationship',{'Id':rid,'Type':R[1:-1]+'/worksheet','Target':'worksheets/sheet'+str(i)+'.xml'})
        sheet = ET.Element(S+'worksheet')
        data = ET.SubElement(sheet,S+'sheetData')
        for n in (1,2):
            row = ET.SubElement(data,S+'row',{'r':str(n)})
            c = ET.SubElement(row,S+'c',{'r':'A'+str(n),'t':'str'})
            ET.SubElement(c,S+'v').text = name if n == 1 else 'literal:one\ntwo'
        parts['xl/worksheets/sheet'+str(i)+'.xml'] = ET.tostring(sheet,encoding='utf-8')
    parts['xl/workbook.xml'] = ET.tostring(w,encoding='utf-8')
    parts['xl/_rels/workbook.xml.rels'] = ET.tostring(rels,encoding='utf-8')
    return parts


def packed(parts):
    b = io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
        for k,v in parts.items():
            z.writestr(k,v)
    return b.getvalue()


def mutate(path, fn):
    p = package()
    root = ET.fromstring(p[path]); fn(root); p[path] = ET.tostring(root,encoding='utf-8')
    return packed(p)


class NativeGridTests(unittest.TestCase):
    def sheet(self, fn, i=2):
        return mutate('xl/worksheets/sheet'+str(i)+'.xml',fn)

    def row(self,x):
        return x.find(S+'sheetData')[1]

    def cell(self,x):
        return self.row(x)[0]

    def numeric(self,x,col,value):
        c = ET.SubElement(self.row(x),S+'c',{'r':col+'2','t':'n'})
        ET.SubElement(c,S+'v').text = value

    def test_literal_grid(self):
        g = read_grid(packed(package()))
        self.assertEqual(set(g),set(WIDTHS))
        self.assertEqual(g['SourceCells'][1][0],'literal:one\ntwo')
        self.assertEqual(len(g['Prescriptions'][0]),30)

    def test_numeric_edit(self):
        g = read_grid(self.sheet(lambda x:self.numeric(x,'I','3')))
        self.assertEqual(g['Prescriptions'][1][8],'3')

    def test_numeric_date_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:self.numeric(x,'C','46391')))

    def test_formula_cache_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:ET.SubElement(self.cell(x),S+'f')))

    def test_hidden_sheet_held(self):
        with self.assertRaises(Hold): read_grid(mutate('xl/workbook.xml',lambda x:x.find(S+'sheets')[0].set('state','hidden')))

    def test_hidden_row_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:self.row(x).set('hidden','1')))

    def test_hidden_col_held(self):
        def change(x): ET.SubElement(ET.SubElement(x,S+'cols'),S+'col',{'min':'1','max':'1','hidden':'1'})
        with self.assertRaises(Hold): read_grid(self.sheet(change))

    def test_duplicate_cell_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:self.row(x).append(ET.fromstring(ET.tostring(self.cell(x))))))

    def test_extra_column_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:self.numeric(x,'AE','1')))

    def test_row_address_mismatch_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:self.cell(x).set('r','A3')))

    def test_extra_package_part_held(self):
        p = package(); p['xl/vbaProject.bin'] = b'fictional'
        with self.assertRaises(Hold): read_grid(packed(p))

    def test_external_relationship_held(self):
        with self.assertRaises(Hold): read_grid(mutate('xl/_rels/workbook.xml.rels',lambda x:x[0].set('TargetMode','External')))

    def test_entity_held(self):
        p = package(); p['xl/workbook.xml'] = b'<!DOCTYPE x [<!ENTITY x "a">]><x/>'
        with self.assertRaises(Hold): read_grid(packed(p))

    def test_escape_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:setattr(self.cell(x).find(S+'v'),'text','_x000D_')))

    def test_unknown_type_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:self.cell(x).set('t','e')))

    def test_merged_cells_held(self):
        with self.assertRaises(Hold): read_grid(self.sheet(lambda x:ET.SubElement(x,S+'mergeCells')))


if __name__ == '__main__': unittest.main()
