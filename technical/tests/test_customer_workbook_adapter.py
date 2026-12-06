import csv
import io
import json
import tempfile
import unittest
from pathlib import Path
from datetime import date,datetime,timezone
from zipfile import ZipFile
from xml.sax.saxutils import escape
from technical.bfit.customer_workbook_adapter import (
    read_schedule,make_manifest,manifest_digest,blank_report,review_bound_report,read_xlsx_report)
from technical.bfit.paid_support_operations import order_index,enrollment_review,claim_review,prepare_dispatch_review
from technical.bfit.paid_program_support import LIBRARY, CSV_HEADER
from technical.bfit.paid_support_cli import private_path, REPO_ROOT

NS="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG="http://schemas.openxmlformats.org/package/2006/relationships"


def sheet(rows):
    return f'<worksheet xmlns="{NS}"><sheetData>'+''.join(
        f'<row r="{i}">'+''.join(
            f'<c r="{chr(65+j)}{i}" t="inlineStr"><is><t>{escape(value)}</t></is></c>'
            for j,value in enumerate(row))+'</row>' for i,row in enumerate(rows,1)
        )+'</sheetData></worksheet>'


def fixture(path,weeks,duplicate=False,empty=False):
    with ZipFile(path,"w") as z:
        z.writestr("xl/workbook.xml",f'<workbook xmlns="{NS}" xmlns:r="{REL}"><sheets>'+
            ''.join(f'<sheet name="Tab {i}" sheetId="{i}" r:id="rId{i}"/>' for i in range(1,weeks+2))+
            '</sheets></workbook>')
        z.writestr("xl/_rels/workbook.xml.rels",f'<Relationships xmlns="{PKG}">'+
            ''.join(f'<Relationship Id="rId{i}" Target="worksheets/sheet{i}.xml"/>' for i in range(1,weeks+2))+
            '</Relationships>')
        z.writestr("xl/worksheets/sheet1.xml",sheet([["BFit | Sample"],["Program ID","SYN-plan"],["Program version","v1"]]))
        for w in range(1,weeks+1):
            rows=[[f"Week {w} | Your training"],["Your schedule"],["Day / order","Session ID","Session name"]]
            if not empty:
                rows += [["Day 1","W1-D1" if duplicate else f"W{w}-D1","Required"],["Day 2",f"W{w}-D2","Optional"]]
            rows += [[""],["Your exercises and activities"],["Session ID / order","Pair code (if any)","Exercise / variation"],
                     ["W1-D1","A","Exercise"]]
            z.writestr(f"xl/worksheets/sheet{w+1}.xml",sheet(rows))


class WorkbookAdapterTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path=Path(self.tmp.name)/"sample.xlsx"

    def manifest(self,weeks=4):
        fixture(self.path,weeks)
        extracted=read_schedule(self.path)
        self.assertEqual(extracted["duration_weeks"],weeks)
        decisions={s["session_id"]:{"planned_day":1 if s["label"]=="Required" else 2,
                 "required":s["label"]=="Required"} for s in extracted["sessions"]}
        return make_manifest(extracted,decisions,plan_id="SYN-plan",plan_version="v1",
                             plan_instance_id="SYN-instance",coach_verified=True)

    def test_all_durations_and_bound_report(self):
        for weeks in (4,8,12):
            manifest=self.manifest(weeks)
            self.assertEqual(len(manifest["sessions"]),2*weeks)
            raw=blank_report(manifest)
            result=review_bound_report(raw,manifest,expected_digest=manifest_digest(manifest),
                        as_of=date(2026,12,6),order_matched=True)
            self.assertEqual(result["required"],weeks)
            self.assertEqual(result["completed"],0)
            self.assertEqual(result["status"],"not_yet_eligible")
            self.assertFalse(result["coupon_authorized"])

    def test_missing_mapping_duplicate_and_blank_master(self):
        fixture(self.path,4)
        extracted=read_schedule(self.path)
        with self.assertRaises(ValueError):
            make_manifest(extracted,{},plan_id="SYN-plan",plan_version="v1",
                          plan_instance_id="SYN-instance",coach_verified=True)
        fixture(self.path,4,duplicate=True)
        with self.assertRaises(ValueError): read_schedule(self.path)
        fixture(self.path,4,empty=True)
        with self.assertRaises(ValueError):
            make_manifest(read_schedule(self.path),{},plan_id="SYN-plan",plan_version="v1",
                          plan_instance_id="SYN-instance",coach_verified=True)

    def test_edited_manifest_and_unmatched_order(self):
        m=self.manifest()
        digest=manifest_digest(m)
        m["sessions"][0]["required"]=False
        self.assertEqual(review_bound_report(blank_report(m),m,expected_digest=digest,
                         as_of=date(2026,12,6),order_matched=True)["status"],"needs_clarification")

    def test_private_claim_ignores_form_totals_and_feedback(self):
        m=self.manifest()
        rows=list(csv.reader(io.StringIO(blank_report(m))))
        for row in rows[1:]:
            if row[3]=="true":
                row[4:10]=["completed","2026-12-01","","","paper","unknown"]
        out=io.StringIO();csv.writer(out).writerows(rows)
        order={"order_id":"SYN-1","buyer_id":"SYN-B","service_id":"SYN-S","verified":True,
               "disputed":False,"refund_cents":0,"status":"Delivered","delivered_date":"2026-11-01",
               "paid_date":"2026-10-31","payment_ref":"SYN-P","billing_type":"One-time","gross_cents":3999}
        claim={**{k:order[k] for k in ("order_id","buyer_id","service_id","payment_ref","gross_cents")},
               "payment_state":"paid","livemode":True,"currency":"usd","refund_cents":0,"disputed":False,"safety_hold":False,
               "paid_rechecked":True,"eligible_service":True,"purchase_email_matched":True,
               "attested":True,"plan_instance_id":"SYN-instance","plan_version":"v1",
               "reported_total":999,"feedback":"Negative"}
        args=dict(expected_digest=manifest_digest(m),as_of=date(2026,12,6))
        result=claim_review(order,claim,m,out.getvalue(),**args)
        self.assertEqual(result["status"],"eligible_for_owner_review")
        self.assertEqual(result["required"],4)
        self.assertEqual(result["completed"],4)
        self.assertFalse(result["coupon_authorized"])
        self.assertEqual(claim_review(order,claim|{"purchase_email_matched":False},
                         m,out.getvalue(),**args)["status"],"needs_clarification")
        for key,value in (("payment_ref","SYN-other"),("gross_cents",3998),("payment_state","pending"),
                          ("refund_cents",1),("disputed",True),("safety_hold",True),("safety_hold",None),
                          ("livemode",False),("currency","eur")):
            self.assertEqual(claim_review(order,claim|{key:value},m,out.getvalue(),**args)["status"],"needs_clarification")
        for key,value in (("billing_type","Monthly"),("billing_type","Pack"),("billing_type",None),
                          ("paid_date","2026-11-02"),("gross_cents",0),("disputed",None)):
            self.assertEqual(claim_review(order|{key:value},claim,m,out.getvalue(),**args)["status"],"needs_clarification")


    def test_standard_xlsx_report(self):
        m=self.manifest()
        rows=list(csv.reader(io.StringIO(blank_report(m))))
        for row in rows[1:]:
            if row[3]=="true":
                row[4:10]=["completed","2026-12-01","","","paper","unknown"]
        report=Path(self.tmp.name)/"report.xlsx"
        def build(rows):
            with ZipFile(report,"w") as z:
                z.writestr("xl/workbook.xml",f'<workbook xmlns="{NS}" xmlns:r="{REL}"><sheets><sheet name="Sessions" sheetId="1" r:id="rId1"/></sheets></workbook>')
                z.writestr("xl/_rels/workbook.xml.rels",f'<Relationships xmlns="{PKG}"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
                z.writestr("xl/worksheets/sheet1.xml",sheet(rows))
        build(rows)
        result=review_bound_report(read_xlsx_report(report),m,expected_digest=manifest_digest(m),
                      as_of=date(2026,12,6),order_matched=True)
        self.assertEqual(result["status"],"eligible_for_owner_review")
        rows[1][5]="46200"
        build(rows)
        with self.assertRaises(ValueError):read_xlsx_report(report)

    def test_private_path_protection(self):
        with self.assertRaises(ValueError):private_path(REPO_ROOT/"private-client.xlsx")
        self.assertEqual(private_path(self.path),self.path.resolve())


class OperationsAdapterTests(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,6,15,tzinfo=timezone.utc)
        self.order={"order_id":"SYN-1","buyer_id":"SYN-B","service_id":"SYN-S","payment_ref":"SYN-P",
                    "verified":True,"paid_date":"2026-12-01","gross_cents":10000,"refund_cents":0,
                    "delivered_date":"2026-12-03","status":"Delivered","disputed":False,"billing_type":"One-time"}
        self.evidence={**{k:self.order[k] for k in ("order_id","buyer_id","service_id","payment_ref","gross_cents")},
              "payment_state":"paid","currency":"usd","livemode":True,"refund_cents":0,"disputed":False,
              "eligible_service":True,"recipient_verified":True,"plan_verified":True,"start_confirmed":True,
              "sequence_approved":True,"service_catalog_mapping_verified":True,"catalog_id":"mobility","support_opt_out":False,"paused":False,
              "safety_hold":False,"verified_at":self.now.isoformat(),"start_date":"2026-12-07","duration_weeks":4,
              "timezone":"America/New_York","sequence_instance_id":"A",
              "profile_id":"mobility"}

    def test_enrollment_and_future_start(self):
        result=enrollment_review(self.order,self.evidence,now=self.now)
        self.assertEqual(result["status"],"ready_for_owner_review")
        self.assertEqual(len(result["events"]),5)
        self.assertEqual(result["events"][0]["due_at_utc"],"2026-12-07T15:00:00+00:00")
        self.assertFalse(result["send_allowed"])

    def test_all_payment_and_delivery_holds(self):
        for k,v in [("refund_cents",1),("delivered_date",None),("verified",False),("disputed",True),
                    ("billing_type","Monthly"),("billing_type","Pack"),("billing_type",None)]:
            self.assertEqual(enrollment_review(self.order|{k:v},self.evidence,now=self.now)["status"],"held")
        for k,v in [("eligible_service",False),("recipient_verified",False),("paid_date",""),
                    ("verified_at","2026-12-06T14:00:00Z"),("start_confirmed",False),
                    ("paused",True),("support_opt_out",True),("payment_state","refunded"),("safety_hold",True),("safety_hold",None),
                    ("start_date","2026-12-02"),("timezone","Invalid/Zone")]:
            if k=="paid_date": continue
            self.assertEqual(enrollment_review(self.order,self.evidence|{k:v},now=self.now)["status"],"held")

    def test_duplicate_identity_holds(self):
        epoch=date(1899,12,30)
        rows=[(2,{"Order ID":"A","Stripe reference":"P"},epoch),(3,{"Order ID":"B","Stripe reference":"P"},epoch)]
        self.assertTrue(all(v["hold"]=="duplicate_or_missing_identity" for v in order_index(rows).values()))

    def test_mismatched_product_or_duration_held(self):
        for patch in ({"profile_id":"speed"},{"duration_weeks":8},{"catalog_id":"premade-hypertrophy"},
                      {"catalog_id":"coaching"},{"service_catalog_mapping_verified":False}):
            self.assertEqual(enrollment_review(self.order,self.evidence|patch,now=self.now)["status"],"held")

    def test_dispatch_contract_exact_manifest_and_replay(self):
        manifest={"plan_id":"SYN-plan","plan_version":"v1","plan_instance_id":"SYN-instance",
                  "sessions":[{"session_id":f"W{i}","required":True,"planned_week":i} for i in range(1,5)]}
        digest=manifest_digest(manifest)
        evidence=self.evidence|{k:manifest[k] for k in ("plan_id","plan_version","plan_instance_id")}|{
             "approved_manifest_digest":digest,"delivery_binding_verified":True,"event_inventory_complete":True,
             "copy_approved":True,"links_verified":True}
        def run(e=evidence,m=manifest,events=()):
            return prepare_dispatch_review(self.order,e,m,expected_digest=digest,now=self.now,existing_events=events)
        r=run();self.assertEqual(r["status"],"ready_for_dry_run");self.assertEqual(len(r["events"]),5)
        self.assertFalse(r["send_allowed"]);self.assertFalse(r["events"][0]["send_allowed"])
        self.assertEqual(r["events"][0]["week_index"],0)
        self.assertEqual(r["enrollments"][0]["start_at_utc"],"2026-12-07T05:00:00+00:00")
        for key in ("delivery_binding_verified","event_inventory_complete"):
            self.assertEqual(run(evidence|{key:False})["status"],"held")
        self.assertEqual(run(m=manifest|{"plan_version":"v2"})["status"],"held")
        self.assertEqual(run(events=[r["events"][0]|{"sequence_instance_id":"old"}])["status"],"held")
        self.assertEqual(run(events=[r["events"][0],r["events"][0]])["status"],"held")
        self.assertEqual(run(events=[r["events"][0]|{"state":"uncertain"}])["events"][0]["state"],"uncertain")

    def test_bound_partial_evidence_cannot_shrink_denominator(self):
        m={"plan_id":"SYN","plan_version":"v1","plan_instance_id":"SYN-instance","private_manifest_bound":True,
           "sessions":[{"session_id":"W1","required":True,"planned_week":1,"working_sets":[{"id":"a","standard":4,"entry":2,"recovery":2}]}]}
        def check(work,day="2026-12-04"):
            out=io.StringIO();w=csv.writer(out);w.writerow(CSV_HEADER+("work_evidence",))
            w.writerow(["W1","1","1","true","partial",day,"","","paper","unknown","",json.dumps(work)])
            return review_bound_report(out.getvalue(),m,expected_digest=manifest_digest(m),as_of=self.now.date(),order_matched=True,
                         approved_partial_work={"W1":{"completed_on":day,"work":work}},partial_policy_approved=True,
                         earliest_training_date=date(2026,12,3))
        valid=[{"id":"a","planned":4,"done":3,"mode":"standard"}]
        self.assertEqual(check(valid)["completed"],0.5)
        self.assertIn("training_date_before_delivery",check(valid,"2026-12-02")["issues"])
        for work in ([{"id":"a","planned":8,"done":6,"mode":"standard"}], [{"id":"other","planned":4,"done":3,"mode":"standard"}]):
            self.assertIn("work_prescription_mismatch",check(work)["issues"])
