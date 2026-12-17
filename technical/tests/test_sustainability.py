import unittest
from dataclasses import replace
from datetime import date,timedelta
from technical.bfit.sustainability import Segment,Week,portfolio,liquidity,replacement_need,demo


class SustainabilityTests(unittest.TestCase):
    def setUp(self):
        self.s=Segment('coach',10,2,3500,360,30,300,10,30,500,0)
        self.p=dict(shared_cash_cost=1000,shared_minutes=60,available_minutes=500,labor_hourly_cents=6000,synthetic=True)
        self.w=[Week((date(2027,1,4)+timedelta(weeks=i)).isoformat(),10000,0,0,2000,1000,1000,5000) for i in range(13)]
        self.c=dict(opening_operating_cash=20000,opening_obligation_reserve=5000,reserve_floor=10000,synthetic=True)

    def test_independent_unit_arithmetic(self):
        r=portfolio([self.s],**self.p)
        self.assertEqual(r['totals']['revenue'],35000)
        self.assertEqual(r['totals']['direct_cash_cost'],5560)
        self.assertEqual(r['total_minutes'],220)
        self.assertEqual(r['cash_surplus'],28440)
        self.assertEqual(r['economic_surplus'],6440)
        self.assertFalse(r['auto_action'])

    def test_shared_cost_once(self):
        r=portfolio([self.s,replace(self.s,key='school')],**self.p)
        self.assertEqual(r['economic_surplus'],19880)

    def test_hold_invalid_and_live(self):
        for s in [replace(self.s,new_accounts=11),replace(self.s,accounts=True),replace(self.s,fee_bps=10001),replace(self.s,refunds=35001)]:
            self.assertEqual(portfolio([s],**self.p)['status'],'hold')
        self.assertEqual(portfolio([self.s,self.s],**self.p)['status'],'hold')
        self.assertEqual(portfolio([self.s],**(self.p|{'synthetic':False}))['status'],'hold')

    def test_capacity_and_negative_contribution(self):
        r=portfolio([replace(self.s,support_minutes=100)],**self.p)
        self.assertEqual(r['status'],'hold_expansion')
        self.assertIn('capacity_exceeded',r['flags'])
        self.assertIn('negative_segment_contribution',r['flags'])

    def test_cash_stock_not_flow(self):
        r=liquidity(self.w,**self.c)
        self.assertEqual(r['weeks'][-1]['ending_operating_cash'],98000)
        self.assertEqual(r['weeks'][-1]['uncommitted_cash'],93000)
        self.assertEqual(r['minimum_uncommitted_cash'],15000)
        self.assertIsNone(r['first_floor_breach'])

    def test_timing_and_opening_floor(self):
        w=[replace(self.w[0],cleared_receipts=0,operating_cost=9000)]+self.w[1:]
        r=liquidity(w,**self.c)
        self.assertEqual(r['first_floor_breach'],'2027-01-04')
        self.assertEqual(r['reserve_shortfall'],6000)
        self.assertEqual(liquidity(self.w,**(self.c|{'opening_obligation_reserve':15000}))['first_floor_breach'],'opening')

    def test_dates_missing_and_live(self):
        for w in [self.w[:-1], [self.w[0]]*13, [replace(self.w[0],start='2027-01-05')]+self.w[1:]]:
            self.assertEqual(liquidity(w,**self.c)['status'],'hold')
        self.assertEqual(liquidity(self.w,**(self.c|{'synthetic':False}))['status'],'hold')

    def test_churn_and_demo(self):
        self.assertEqual(replacement_need(201,500,synthetic=True)['replacement_accounts'],11)
        self.assertEqual(replacement_need(201,10001,synthetic=True)['status'],'hold')
        r=demo()
        self.assertIsNone(r['actual_metrics'])
        self.assertLess(r['support_shock']['economic_surplus'],r['base']['economic_surplus'])
        self.assertEqual(r['cash_base']['weeks'][-1]['ending_operating_cash'],r['cash_delayed']['weeks'][-1]['ending_operating_cash'])


if __name__=='__main__': unittest.main()
