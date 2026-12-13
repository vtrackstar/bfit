import unittest
from test_calendar_source import workbook
from contextual_calendar import contextual_calendar, Hold


def fixture(**kwargs):
    data=workbook(**kwargs)
    import io, zipfile
    src=io.BytesIO(data); dst=io.BytesIO()
    with zipfile.ZipFile(src) as z, zipfile.ZipFile(dst,'w') as out:
        for name in z.namelist():
            value=z.read(name)
            if name=='xl/worksheets/sheet1.xml':
                value=value.decode().replace('</row><row r="2">','<c r="I1" t="inlineStr"><is><t>Phase</t></is></c><c r="J1" t="inlineStr"><is><t>Microcycle</t></is></c></row><row r="2">',1).replace('</row><row r="3">','<c r="I2" t="inlineStr"><is><t>Base</t></is></c><c r="J2" t="inlineStr"><is><t>Week 1</t></is></c></row><row r="3">',1).replace('</mergeCells>','<mergeCell ref="I2:I3"/><mergeCell ref="J2:J3"/></mergeCells>')
            out.writestr(name,value)
    return dst.getvalue()


def run(data=None, scope=False, cols=None):
    return contextual_calendar(data if data is not None else fixture(),0,'A',2,4,cols if cols is not None else {'phase':9,'microcycle':10},scope)


class Test(unittest.TestCase):
    def test_source_occurrences_exact(self):
        x=run(); self.assertEqual([o['address'] for o in x['occurrences']],['B2','C3']); self.assertEqual(x['coverage']['populated'],2)
    def test_dates_linked_not_approved(self):
        x=run(); self.assertEqual(x['occurrences'][1]['proposedDate'], '2027-01-12'); self.assertFalse(x['occurrences'][1]['dateReviewed'])
    def test_context_anchor_linked(self):
        o=run()['occurrences'][1]; self.assertEqual((o['phaseAnchor'],o['microcycleAnchor']),('I2','J2')); self.assertFalse(o['contextReviewed'])
    def test_blank_future_not_inherited(self):
        x=run(); self.assertIsNone(x['hierarchy'][2]['phase']['anchor']); self.assertEqual(len(x['weekDates']),3)
    def test_merged_scope_stays_unresolved(self):
        x=run(scope=True); self.assertIn('merged-scope-review',x['draftInput']['manifest']['candidates'][1]['criticalIssues'])
    def test_original_text_retained(self):
        x=run(); self.assertEqual(x['draftInput']['manifest']['candidates'][1]['raw'],'Sprint hard')
    def test_scope_defaults_unconfirmed(self): self.assertFalse(run()['draftInput']['scopeConfirmed'])
    def test_no_authority_even_with_scope(self):
        x=run(scope=True); self.assertFalse(x['assignmentAuthorized']);self.assertFalse(x['persistenceAuthorized']);self.assertEqual(x['authority'],'none')
    def test_wrong_mapping_held(self):
        with self.assertRaises(Hold): run(cols={'phase':10,'microcycle':9})
    def test_outside_scope_held(self):
        with self.assertRaises(Hold): run(fixture(extra='<row r="5"><c r="B5" t="inlineStr"><is><t>Extra</t></is></c></row>'))
    def test_fingerprint_bound(self):
        import hashlib
        b=fixture();x=run(b);self.assertEqual(x['sourceFingerprint'],hashlib.sha256(b).hexdigest());self.assertEqual(x['draftInput']['inventory']['fingerprint'],x['sourceFingerprint'])
    def test_whitespace_not_training(self):
        x=run(fixture(change=('Sprint hard',' ')));self.assertEqual(x['occurrences'][1]['kind'],'blank-or-whitespace')

if __name__=='__main__':unittest.main()
