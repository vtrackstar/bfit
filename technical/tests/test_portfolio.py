import unittest
from dataclasses import replace
from datetime import date,timedelta
from technical.bfit.portfolio import inventory,Allocation,capacity_plan,review_one_time,review_recurring,RecurringCohort,demo
from technical.bfit.pricing import Cohort,Week

class PortfolioTests(unittest.TestCase):
    def plan(self,allocations,available=1000,existing=100):
        return capacity_plan(available_minutes=[available]*4,existing_minutes=[existing]*4,allocations=allocations,obligations_verified=True)
    def test_inventory(self):
        i=inventory()
        self.assertEqual(len(i),36)
        self.assertEqual(sum(r["family"]=="program" for r in i.values()),28)
        self.assertEqual(sum(r["family"]=="video" for r in i.values()),6)
        self.assertEqual(i["coaching:S11"]["price_cents"],49900)
        self.assertTrue(all(not r["sales_enabled"] for r in i.values()))
        self.assertIsNone(i["program:foundation"]["service_id"])

    def test_coaching_accumulates_and_packs_reserve_all(self):
        p=self.plan([Allocation("coaching:S10",(1,1,1,1),35),Allocation("video:video-exercise-3",(1,0,0,0),20)])
        self.assertEqual([w["new_reserved_minutes"] for w in p["weeks"]],[95,70,105,140])
        self.assertEqual(p["allocations"]["coaching:S10"]["ongoing_weekly_minutes"],140)

    def test_shared_overload(self):
        r=demo()
        self.assertEqual(r["fit"]["status"],"fits_for_owner_review")
        self.assertEqual(r["overbooked"]["status"],"hold_shared_capacity_exceeded")
        self.assertFalse(r["fit"]["sales_enabled"])

    def test_missing_obligations_and_duplicate(self):
        a=Allocation("coaching:S10",(1,0,0,0),35)
        self.assertEqual(capacity_plan(available_minutes=[1000]*4,existing_minutes=[100]*4,allocations=[a])["status"],"hold_unverified_existing_obligations")
        self.assertEqual(self.plan([a,a])["status"],"hold_duplicate_allocation")
        self.assertEqual(self.plan([replace(a,minutes_per_unit=0)])["status"],"hold_unknown_service_or_workload")

    def test_all_one_time_services_use_shared_gate(self):
        for key,row in inventory().items():
            if row["billing"]=="one_time":
                p=self.plan([Allocation(key,(2,2,2,2),10)])
                b=Cohort(row["price_cents"],4,100,20,100)
                result=review_one_time(key,p,[],b,[],normal_weekly_opportunities=10)
                self.assertEqual(result["status"],"hold_insufficient_history")

    def test_recurring_guards(self):
        w=[Week((date(2026,7,13)+timedelta(weeks=i)).isoformat(),2 if i<12 else 8,5) for i in range(20)]
        for key in ("coaching:S10","coaching:S11"):
            price=inventory()[key]["price_cents"]
            plan=self.plan([Allocation(key,(5,5,5,5),35)])
            b=RecurringCohort(Cohort(price,8,1000,300,price//2),270,240,1000,3,True)
            c=RecurringCohort(Cohort(price*114//100,8,1000,170,price//2),160,145,1000,3,True)
            kwargs=dict(normal_four_week_opportunities=100,quality_verified=True,cost_verified=True,evidence_matched=True,future_capacity_verified=True)
            r=review_recurring(key,plan,w,b,[c],**kwargs)
            self.assertFalse(r["auto_price_change"])
            self.assertFalse(r["existing_client_price_change"])
            self.assertEqual(review_recurring(key,plan,w,b,[c],**(kwargs|{"future_capacity_verified":False}))["status"],"hold_unverified_coaching_evidence_or_future_capacity")
            bad=review_recurring(key,plan,w,b,[replace(c,observed_months=2)],**kwargs)
            self.assertEqual(bad["candidates"][0]["reason"],"invalid_or_immature_renewal_cohort")
            bad=review_recurring(key,plan,w,b,[replace(c,renewed_month3=1)],**kwargs)
            self.assertEqual(bad["candidates"][0]["reason"],"retention_risk")
            viral=w[:12]+[replace(x,intents=2,shock=(i==3)) for i,x in enumerate(w[12:])]
            self.assertEqual(review_recurring(key,plan,viral,b,[c],**kwargs)["status"],"hold_no_sustained_pressure")

if __name__=="__main__":
    unittest.main()
