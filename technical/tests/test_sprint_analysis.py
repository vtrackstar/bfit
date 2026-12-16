import unittest
from technical.bfit.sprint_analysis import preview_csv, analyze, export_csv

HEADERS="athlete_id,test_date,protocol_id,protocol_version,distance_m,total_time_s,athlete_name,group,session_id,start_type,rep_number,split_distance_m,split_order,split_time_s,surface,context,source,source_device"
def line(a="A1",day="2026-04-01",time="4.20",rep="1",split=""):
    order = "1" if split else ""
    split_time = "2.1" if split else ""
    return f"{a},{day},10m,v1,10,{time},Athlete A,Varsity,S1,standing,{rep},{split},{order},{split_time},track,dry,manual,stopwatch"

class SprintAnalysisTests(unittest.TestCase):
    def csv(self,*rows): return HEADERS+"\n"+"\n".join(rows)+"\n"
    def test_preview_preserves_rows_and_does_not_persist(self):
        r=preview_csv(self.csv(line(),line("B2","2026-04-02","4.5")))
        self.assertEqual(r["status"],"preview_only")
        self.assertEqual(len(r["accepted"]),2)
        self.assertFalse(r["persisted"])
        self.assertEqual(r["accepted"][0].source_row,2)
        self.assertEqual(r["accepted"][0].raw["total_time_s"],"4.20")
    def test_duplicate_identity_and_bad_rows(self):
        r=preview_csv(self.csv(line(),line()))
        self.assertEqual(len(r["accepted"]),1)
        self.assertEqual(r["duplicate_rows"][0]["source_row"],3)
        r=preview_csv(self.csv(line(day="not-a-date")))
        self.assertEqual(r["rejected"][0]["reason"],"invalid_test_date_use_YYYY_MM_DD")
    def test_missing_headers_and_limits(self):
        self.assertEqual(preview_csv("athlete_id,total_time_s\nA,4")["status"],"hold_unknown_or_missing_headers")
        self.assertEqual(preview_csv("x"*5_000_001)["status"],"hold_invalid_or_oversized_csv")
    def test_protocol_incomparability_separates_profiles(self):
        rows=preview_csv(self.csv(line(),line("A1","2026-04-02","4.1","2")))
        views=analyze(rows["accepted"])
        self.assertEqual(len(views["athletes"]["A1"]["protocol_profiles"]),1)
        self.assertEqual(views["athletes"]["A1"]["protocol_profiles"][0]["efforts"]["count"],2)
        self.assertFalse(views.get("auto_rank",False))
    def test_multiple_split_rows_count_as_one_effort(self):
        first=line(split="5")
        second=line(split="10").replace(",1,10,2.1,",",2,10,2.1,")
        rows=preview_csv(self.csv(first,second))
        self.assertEqual(len(rows["accepted"]),2)
        view=analyze(rows["accepted"])
        profile=view["athletes"]["A1"]["protocol_profiles"][0]
        self.assertEqual(profile["efforts"]["count"],1)
        self.assertEqual(len(profile["split_profile"]),2)
    def test_context_change_is_not_combined(self):
        a=line()
        b=line("A1","2026-04-02","4.0","2").replace("dry","wet")
        rows=preview_csv(self.csv(a,b))
        views=analyze(rows["accepted"])
        self.assertEqual(len(views["athletes"]["A1"]["protocol_profiles"]),2)
    def test_split_validation_and_export(self):
        bad=line(split="11").replace(",1,2.1,",",1,2.1,")
        # explicit split longer than total distance
        bad=bad.replace(",10,4.20,",",10,4.20,")
        r=preview_csv(self.csv(line(split="5"),bad))
        self.assertEqual(len(r["accepted"]),1)
        self.assertEqual(r["rejected"][0]["reason"],"split_exceeds_total_distance")
        out=export_csv(r["accepted"])
        self.assertIn("source_row,athlete_id",out)
        self.assertIn("4.20",out)

if __name__=="__main__": unittest.main()
