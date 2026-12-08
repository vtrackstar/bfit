"""Qualification boundary only. Do not expand production permissions."""
import unittest
from .training_sync_snapshot import validate
from .contracts import Hold

class ConnectedFamilyCoverageTests(unittest.TestCase):
    def test_scope(self):
        supported=("bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1","bfit-first-5k-dev-v1")
        remaining=("bfit-glutes-v1","bfit-mobility-draft-v1","bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1")
        for key in supported:
            with self.subTest(key=key):
                self.assertEqual(validate([[key,'{}']]),[[key,'{}']])
        for key in remaining:
            with self.subTest(key=key),self.assertRaises(Hold):
                validate([[key,'{}']])
        with self.assertRaises(Hold):
            validate([[key,'{}'] for key in supported+remaining])
