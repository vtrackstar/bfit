import unittest
from prescription_source import inspect_text, prescription_review, Hold
from test_contextual_calendar import fixture


def framed(body):
    return 'Session label\n*\n'+body+'\n*'


class Test(unittest.TestCase):
    def test_roundtrip(self):
        raw=' Label \n*\n4x15m, 2x25m\n\n*'
        self.assertEqual('\n'.join(x['raw'] for x in inspect_text(raw,'unresolved')),raw)
    def test_series(self):
        x=inspect_text(framed('4x15m, 2x25m'),'unresolved')[2]
        self.assertEqual(x['proposal']['groups'],[{'count':4,'distance':15,'unit':'m'},{'count':2,'distance':25,'unit':'m'}])
    def test_nested(self):
        x=inspect_text(framed('2x (3xFly 15m) w/ 25m Acceleration Zone'),'unresolved')[2]
        self.assertEqual(x['proposal'],{'outerCount':2,'innerCount':3,'flyDistance':15,'accelerationZone':25,'unit':'m'})
    def test_circuit_basis_unknown(self):
        x=inspect_text(framed('4x20sec Isometric Circuit'),'unresolved')[2]
        self.assertEqual(x['proposal'],{'count':4,'statedSeconds':20,'basis':None})
    def test_compound_held(self):
        x=inspect_text(framed('4x20sec Isometric Circuit, Squats'),'unresolved')[2]
        self.assertIsNone(x['proposal'])
    def test_unknown_title(self):
        self.assertEqual(inspect_text('Track meet?','unresolved')[0]['kind'],'review-text')
    def test_no_framing_no_dose(self):
        self.assertIsNone(inspect_text('4x15m, 2x25m','unresolved')[0]['proposal'])
    def test_rest(self):
        self.assertEqual(inspect_text('Off','rest-proposal')[0]['kind'],'rest-proposal')
    def test_rest_qualifier(self):
        self.assertEqual(inspect_text('Off (travel)','unresolved')[0]['kind'],'review-text')
    def test_blank(self):
        self.assertEqual(inspect_text(' ','blank-or-whitespace')[0]['kind'],'blank')
    def test_limits(self):
        with self.assertRaises(Hold): inspect_text('x'*8193,'unresolved')
        with self.assertRaises(Hold): inspect_text('\n'*200,'unresolved')
    def test_integrated(self):
        x=prescription_review(fixture(),0,'A',2,4,{'phase':9,'microcycle':10})
        self.assertEqual([e['address'] for e in x['entries']],['B2','C3']);self.assertFalse(x['assignmentAuthorized']);self.assertFalse(x['persistenceAuthorized']);self.assertTrue(all(not l['reviewed'] for e in x['entries'] for l in e['lines']))


if __name__=='__main__': unittest.main()
