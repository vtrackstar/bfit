import io, unittest, zipfile
from datetime import date
from calendar_source import selected_calendar, draft_input, serial_date, Hold
from layout_inventory import S,R


def workbook(*, change=None, hidden=False, extra='', epoch='0'):
    header=''.join(f'<c r="{c}1" t="inlineStr"><is><t>{d}</t></is></c>' for c,d in zip('BCDEFGH',['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']))
    sheet=f'<sheetData><row r="1">{header}</row><row r="2"><c r="A2" s="1"><v>46391</v></c><c r="B2" t="inlineStr"><is><t>Off</t></is></c></row><row r="3"><c r="A3" s="1"><f t="shared" si="1" ref="A3:A4">A2+7</f><v>46398</v></c><c r="C3" t="inlineStr"><is><t>Sprint hard</t></is></c></row><row r="4"><c r="A4" s="1"><f t="shared" si="1"/><v>46405</v></c></row>{extra}</sheetData><mergeCells><mergeCell ref="C3:D3"/></mergeCells>'
    if change: sheet=sheet.replace(*change)
    if hidden: sheet='<cols><col min="3" max="3" hidden="1"/></cols>'+sheet
    parts={'xl/workbook.xml':f'<workbook xmlns="{S[1:-1]}" xmlns:r="{R[1:-1]}"><workbookPr date1904="{epoch}"/><sheets><sheet name="Fixture" r:id="r1"/></sheets></workbook>','xl/_rels/workbook.xml.rels':'<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>','xl/worksheets/sheet1.xml':f'<worksheet xmlns="{S[1:-1]}">{sheet}</worksheet>','xl/styles.xml':f'<styleSheet xmlns="{S[1:-1]}"><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>'}
    b=io.BytesIO()
    with zipfile.ZipFile(b,'w') as z:
        for n,v in parts.items():z.writestr(n,v)
    return b.getvalue()


class TestCalendar(unittest.TestCase):
    def run_source(self,**kw): return selected_calendar(workbook(**kw),0,'A',2,4)
    def test_shared_cache_and_coverage(self):
        x=self.run_source();self.assertEqual(x['coverage'],{'positions':21,'populated':2,'mergeCovered':1,'blank':18,'outsideScopePopulated':0});self.assertEqual([d['origin'] for d in x['weekDates']],['literal','shared-master-cache','shared-follower-cache']);self.assertTrue(all(not d['reviewed'] for d in x['weekDates']))
    def test_bad_cache(self):
        with self.assertRaises(Hold):self.run_source(change=('46398','46399'))
    def test_bad_shared_follower(self):
        with self.assertRaises(Hold):self.run_source(change=('si="1"/>','si="2"/>'))
    def test_external_formula(self):
        with self.assertRaises(Hold):self.run_source(change=('A2+7','[external]A2+7'))
    def test_non_date_style(self):
        with self.assertRaises(Hold):self.run_source(change=('r="A2" s="1"','r="A2" s="0"'))
    def test_epoch(self):
        self.assertEqual(serial_date('0',True),date(1904,1,1));self.assertEqual(serial_date('61',False),date(1900,3,1))
        with self.assertRaises(Hold):serial_date('60',False)
    def test_fractional_serial(self):
        with self.assertRaises(Hold):serial_date('46391.5',False)
    def test_scope_default(self):
        x=draft_input(workbook(),0,'A',2,4);self.assertFalse(x['scopeConfirmed']);self.assertTrue(all(not r['roleReviewed'] for r in x['manifest']['regions']))
    def test_preserve_unresolved_merge(self):
        x=draft_input(workbook(),0,'A',2,4,True);c=x['manifest']['candidates'];self.assertEqual(c[0]['kind'],'instruction');self.assertEqual(c[1]['raw'],'Sprint hard');self.assertEqual(c[1]['kind'],'unresolved');self.assertIn('merged-scope-review',c[1]['criticalIssues']);self.assertEqual(len(x['inventory']['coordinates']),2)
    def test_outside_scope(self):
        with self.assertRaises(Hold):draft_input(workbook(extra='<row r="5"><c r="B5" t="inlineStr"><is><t>Extra</t></is></c></row>'),0,'A',2,4)
    def test_hidden_axis(self):
        with self.assertRaises(Hold):self.run_source(hidden=True)
    def test_wrong_scope(self):
        with self.assertRaises(Hold):selected_calendar(workbook(),0,'A',2,5)

if __name__=='__main__':unittest.main()
