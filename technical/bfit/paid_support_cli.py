"""Owner-only offline command-line bridge. Use private local paths, never public CI."""
from argparse import ArgumentParser
from pathlib import Path
from datetime import date, datetime
import json
from .customer_workbook_adapter import read_schedule, make_manifest, manifest_digest, blank_report, read_xlsx_report
from .paid_support_operations import read_private_orders, enrollment_review, claim_review, prepare_dispatch_review


REPO_ROOT = Path(__file__).resolve().parents[2]

def private_path(path):
    resolved = Path(path).expanduser().resolve()
    if resolved == REPO_ROOT or REPO_ROOT in resolved.parents:
        raise ValueError("Use private input/output paths outside the repository.")
    return resolved

def read_json(path):
    return json.loads(private_path(path).read_text(encoding="utf-8"))


def write_new(path, content):
    # No overwrite of a prior approved artifact.
    with private_path(path).open("x",encoding="utf-8",newline="") as f:
        f.write(content)


def main():
    p=ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    i=sub.add_parser("inspect");i.add_argument("customer_workbook");i.add_argument("output")
    b=sub.add_parser("prepare");b.add_argument("customer_workbook");b.add_argument("approved_mapping")
    b.add_argument("manifest_output");b.add_argument("blank_report_output")
    e=sub.add_parser("enrollment");e.add_argument("master_workbook");e.add_argument("verified_snapshot")
    e.add_argument("as_of");e.add_argument("output")
    d=sub.add_parser("dispatch-review");d.add_argument("master_workbook");d.add_argument("verified_snapshot");d.add_argument("approved_manifest");d.add_argument("existing_events");d.add_argument("as_of");d.add_argument("output")
    c=sub.add_parser("claim");c.add_argument("master_workbook");c.add_argument("matched_claim")
    c.add_argument("approved_manifest");c.add_argument("submitted_csv");c.add_argument("as_of");c.add_argument("output")
    args=p.parse_args()
    if args.command=="inspect":
        result=read_schedule(private_path(args.customer_workbook))
        write_new(args.output,json.dumps(result,indent=2,ensure_ascii=False))
    elif args.command=="prepare":
        m=read_json(args.approved_mapping)
        manifest=make_manifest(read_schedule(private_path(args.customer_workbook)),m["decisions"],
            plan_id=m["plan_id"],plan_version=m["plan_version"],plan_instance_id=m["plan_instance_id"],
            coach_verified=m.get("coach_verified",False))
        # The private digest must be recorded against the original delivered order.
        result={"manifest":manifest,"digest":manifest_digest(manifest)}
        if private_path(args.manifest_output).exists() or private_path(args.blank_report_output).exists() or (
                private_path(args.manifest_output)==private_path(args.blank_report_output)):
            raise FileExistsError("Use two distinct new output paths")
        write_new(args.manifest_output,json.dumps(result,indent=2,ensure_ascii=False))
        write_new(args.blank_report_output,blank_report(manifest))
    elif args.command=="enrollment":
        evidence=read_json(args.verified_snapshot)
        order=read_private_orders(private_path(args.master_workbook)).get(evidence["order_id"])
        result=enrollment_review(order,evidence,now=datetime.fromisoformat(args.as_of.replace("Z","+00:00")))
        write_new(args.output,json.dumps(result,indent=2,ensure_ascii=False))
    elif args.command=="dispatch-review":
        evidence=read_json(args.verified_snapshot)
        order=read_private_orders(private_path(args.master_workbook)).get(evidence["order_id"])
        m=read_json(args.approved_manifest)["manifest"]
        result=prepare_dispatch_review(order,evidence,m,expected_digest=evidence["approved_manifest_digest"],
            now=datetime.fromisoformat(args.as_of.replace("Z","+00:00")),existing_events=read_json(args.existing_events))
        write_new(args.output,json.dumps(result,indent=2,ensure_ascii=False))
    elif args.command=="claim":
        claim=read_json(args.matched_claim)
        m=read_json(args.approved_manifest)["manifest"]
        order=read_private_orders(private_path(args.master_workbook)).get(claim["order_id"])
        # Digest comes from the matched private order record, not the submitted file.
        report=private_path(args.submitted_csv)
        if report.suffix.lower() == ".xlsx":
            raw_report=read_xlsx_report(report)
        elif report.suffix.lower() == ".csv":
            raw_report=report.read_text(encoding="utf-8-sig")
        else:
            raise ValueError("Use a standard CSV or Sessions XLSX report")
        result=claim_review(order,claim,m,raw_report,
            expected_digest=claim["approved_manifest_digest"],as_of=date.fromisoformat(args.as_of),
            approved_adaptations=claim.get("approved_adaptations",[]),
            approved_partial_work=claim.get("approved_partial_work",{}),
            partial_policy_approved=claim.get("partial_policy_approved",False))
        write_new(args.output,json.dumps(result,indent=2,ensure_ascii=False))
    print("Private review output saved. No email, coupon or workbook changes performed.")


if __name__=="__main__":
    main()
