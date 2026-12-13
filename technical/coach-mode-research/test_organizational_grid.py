import unittest
from organizational_grid import week_grid


def cell(a, v, kind='literal'):
    return {'address': a, 'value': v, 'kind': kind, 'type': 's'}


def sheet(cells, merges=(), state='visible'):
    return {'cells': cells, 'merges': list(merges), 'state': state}


class GridTests(unittest.TestCase):
    def test_repeated_week_sections(self):
        s = sheet([cell('A8','Block A'), cell('E8','Block B'), cell('A10','Week 1'),
                   cell('C10','Week 2'), cell('E10','Week 1'), cell('G10','Week 2'),
                   cell('A12','Movement A'), cell('E12','Movement B')],
                  ['A8:D9','E8:H9','A10:B11','C10:D11','E10:F11','G10:H11','A12:B13','E12:F13'])
        r = week_grid(s)
        self.assertEqual([(b['week'],b['parent']) for b in r['bands']], [(1,'A8'),(2,'A8'),(1,'E8'),(2,'E8')])
        self.assertEqual(r['bands'][0]['child_headers'], ['A12'])
        self.assertEqual(r['disposition'], 'REVIEW_REQUIRED')
        self.assertEqual(r['authority'], 'none')

    def test_unmerged_unknown_extent(self):
        self.assertEqual(week_grid(sheet([cell('A1','Week 1'),cell('B1','Week 2')]))['disposition'],'HOLD')

    def test_vertical_not_horizontal(self):
        self.assertEqual(week_grid(sheet([cell('A1','Week 1'),cell('A2','Week 2')]))['bands'],[])

    def test_formula_not_literal(self):
        self.assertEqual(week_grid(sheet([cell('A1','Week 1','formula'),cell('C1','Week 2')]))['bands'],[])

    def test_repeated_rows_preserved(self):
        r=week_grid(sheet([cell('A2','Week 1'),cell('C2','Week 2'),cell('A8','Week 1'),cell('C8','Week 2')]))
        self.assertEqual([b['anchor'] for b in r['bands']],['A2','C2','A8','C8'])

    def test_repeated_week_held(self):
        r=week_grid(sheet([cell('A1','Week 1'),cell('C1','Week 1')]))
        self.assertIn('repeated week in same unresolved/explicit scope',r['bands'][1]['flags'])

    def test_hidden_held(self):
        self.assertEqual(week_grid(sheet([],state='hidden'))['disposition'],'HOLD')

    def test_overlap_rejected(self):
        with self.assertRaises(ValueError): week_grid(sheet([],['A1:B2','B2:C3']))

    def test_huge_merge_rejected(self):
        with self.assertRaises(ValueError): week_grid(sheet([],['A1:XFD1048576']))

    def test_duplicate_address(self):
        with self.assertRaises(ValueError): week_grid(sheet([cell('A1','Week 1'),cell('A1','Week 2')]))

    def test_no_parent_guess(self):
        r=week_grid(sheet([cell('A1','Block A'),cell('A4','Week 1'),cell('C4','Week 2')],['A1:D1','A4:B4','C4:D4']))
        self.assertIsNone(r['bands'][0]['parent'])


if __name__ == '__main__': unittest.main()
