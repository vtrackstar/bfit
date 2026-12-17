import unittest, io, zipfile
from source_inventory import inventory_xlsx, inventory_docx, Hold, open_package, S, W
SS=S[1:-1]; WW=W[1:-1]; R='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
def pack(parts):
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
        for n,v in parts.items(): z.writestr(n,v)
    return b.getvalue()
def book(sheet,extra=None,state='visible'):
    p={'xl/workbook.xml':f'<workbook xmlns="{SS}" xmlns:r="{R}"><sheets><sheet name="Training" sheetId="1" state="{state}" r:id="r1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':f'<worksheet xmlns="{SS}">{sheet}</worksheet>'}
    p.update(extra or {}); return pack(p)
class Test(unittest.TestCase):
    def test_hidden(self): self.assertEqual(inventory_xlsx(book('<sheetData/>',state='hidden'))['sheets'][0]['state'],'hidden')
    def test_zero_blank_formula(self):
        r=inventory_xlsx(book('<sheetData><row><c r="A1"><v>0</v></c><c r="B1"/><c r="C1"><f>1-1</f><v>0</v></c><c r="D1"><f>1+1</f></c></row></sheetData>'))['sheets'][0]['cells'];self.assertEqual([(c['address'],c['kind'],c['value']) for c in r],[('A1','literal','0'),('C1','formula','0'),('D1','formula',None)])
    def test_merge(self): self.assertEqual(inventory_xlsx(book('<sheetData/><mergeCells><mergeCell ref="A1:A4"/></mergeCells>'))['sheets'][0]['merges'],['A1:A4'])
    def test_shared(self):
        r=inventory_xlsx(book('<sheetData><row><c r="A1" t="s"><v>0</v></c></row></sheetData>',{'xl/sharedStrings.xml':f'<sst xmlns="{SS}"><si><r><t>one</t></r><r><t> two</t></r></si></sst>'}));self.assertEqual(r['sheets'][0]['cells'][0]['value'],'one two')
    def test_week(self):
        s=''.join(f'<c r="{chr(65+i)}1" t="inlineStr"><is><t>{d}</t></is></c>' for i,d in enumerate(['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'])); self.assertEqual(inventory_xlsx(book('<sheetData><row>'+s+'</row></sheetData>'))['sheets'][0]['layout'],'horizontal-week')
    def test_duplicate_cell(self):
        with self.assertRaises(Hold): inventory_xlsx(book('<sheetData><row><c r="A1"/><c r="A1"/></row></sheetData>'))
    def test_bad_shared_index(self):
        with self.assertRaises(Hold): inventory_xlsx(book('<sheetData><row><c r="A1" t="s"><v>99</v></c></row></sheetData>'))
    def test_zip_traversal(self):
        with self.assertRaises(Hold): open_package(pack({'../bad':'x'}))
    def test_macro(self):
        with self.assertRaises(Hold): open_package(pack({'xl/vbaProject.bin':'x'}))
    def test_dtd(self):
        with self.assertRaises(Hold): inventory_docx(pack({'word/document.xml':'<!DOCTYPE x><x/>'}))
    def test_doc_order_and_merge(self):
        d=f'<w:document xmlns:w="{WW}"><w:body><w:p><w:r><w:t>Warmup</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>Session</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>Other section</w:t></w:r></w:p></w:body></w:document>';r=inventory_docx(pack({'word/document.xml':d}));self.assertEqual([b['kind'] for b in r['blocks']],['paragraph','table','paragraph']);self.assertEqual(r['blocks'][1]['rows'][0][0]['span'],'2');self.assertEqual(r['authority'],'none')

    def test_docx_paragraph_style_numbering_breaks_and_cell_provenance(self):
        d=f'<w:document xmlns:w="{WW}"><w:body><w:p><w:pPr><w:pStyle w:val="Heading2"/><w:numPr><w:ilvl w:val="1"/><w:numId w:val="7"/></w:numPr></w:pPr><w:r><w:t>Week 1</w:t><w:br w:type="page"/></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Bench press</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'
        result=inventory_docx(pack({'word/document.xml':d}))
        heading=result['blocks'][0]
        self.assertEqual(heading['style'],'Heading2')
        self.assertEqual(heading['numbering'],{'id':'7','level':'1'})
        self.assertEqual(heading['breaks'],['page'])
        cell=result['blocks'][1]['rows'][0][0]
        self.assertEqual((cell['row'],cell['column']),(0,0))
        self.assertEqual(cell['paragraphs'][0]['text'],'Bench press')

if __name__=='__main__': unittest.main()
