import unittest
from dataclasses import replace
from technical.bfit.continuity import Evidence,tabletop,restore_drill

class ContinuityTests(unittest.TestCase):
    def test_founder(self):
        e=Evidence('founder_absence',contained=True,commitments_reviewed=True,communications_reviewed=True)
        self.assertIn('authority_verified',tabletop(e,rto=60,rpo=0,synthetic=True)['missing'])
        self.assertEqual(tabletop(replace(e,authority_verified=True),rto=60,rpo=0,synthetic=True)['status'],'tabletop_ready_for_owner_review')
    def test_outage(self):
        e=Evidence('provider_outage',True,True,True,True,True,True,True,True,61,11)
        r=tabletop(e,rto=60,rpo=10,synthetic=True); self.assertEqual(r['missing'],['rto_breach','rpo_breach'])
        self.assertEqual(tabletop(replace(e,recovery_minutes=60,data_loss_minutes=10),rto=60,rpo=10,synthetic=True)['status'],'tabletop_ready_for_owner_review')
    def test_cash_and_departure(self):
        self.assertIn('balances_reconciled',tabletop(Evidence('cash_mismatch'),rto=60,rpo=0,synthetic=True)['missing'])
        self.assertIn('access_verified',tabletop(Evidence('access_departure'),rto=60,rpo=0,synthetic=True)['missing'])
    def test_privacy(self):
        r=tabletop(Evidence('privacy_incident',contained=True),rto=60,rpo=0,synthetic=True); self.assertIn('communications_reviewed',r['missing']); self.assertFalse(r['auto_action'])
    def test_restore(self):
        r=restore_drill(synthetic=True); self.assertEqual(r['status'],'isolated_restore_pass'); self.assertEqual(r['restored_records'],2); self.assertEqual(r['post_backup_records_not_restored'],1); self.assertIsNone(r['production_rpo'])
    def test_corrupt(self): self.assertEqual(restore_drill(corrupt=True,synthetic=True)['status'],'hold_corrupt_or_mismatched_backup')
    def test_live(self): self.assertEqual(restore_drill()['status'],'hold'); self.assertEqual(tabletop(Evidence('founder_absence'),rto=60,rpo=0)['status'],'hold')
