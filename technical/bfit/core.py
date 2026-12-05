"""Read-only catalog projection and synthetic gates; no provider integrations."""
import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

def database():
    conn = sqlite3.connect(":memory:")
    conn.row_factory = sqlite3.Row
    conn.executescript((ROOT / "technical/sql/001_synthetic.sql").read_text())
    return conn

def project_catalog(conn, programs, videos):
    rows = []
    for group in programs["groups"]:
        for item in group["items"]:
            rows.append(("program", item["id"], programs["version"], item.get("serviceId"),
                         programs["currency"], item.get("priceCents", group["priceCents"]),
                         item.get("weeks", group["weeks"]), None, item["state"]))
    for family in videos["families"]:
        for price in family["prices"]:
            rows.append(("video", price["sku"], videos["version"], None, videos["currency"],
                         price["cents"], None, price["credits"], videos["status"]))
    with conn:
        conn.executemany("INSERT INTO catalog(family,product_key,catalog_version,service_id,currency,price_cents,weeks,credits,source_status) VALUES (?,?,?,?,?,?,?,?,?)", rows)
    return len(rows)

def load_catalog(conn):
    def read(name):
        return json.loads((ROOT / "config" / name).read_text())
    return project_catalog(conn, read("bfit-program-catalog.json"), read("bfit-video-review-catalog.json"))

def readiness(*, suitability, payment_verified, intake_accepted, intake_version, approved_version, owner_approved):
    """Illustrative review routing only. All outputs forbid automated action."""
    if suitability != "accepted":
        stage = "hold_suitability"
    elif payment_verified is not True:
        stage = "hold_payment"
    elif intake_accepted is not True or not isinstance(intake_version, str) or not intake_version.strip():
        stage = "hold_intake"
    elif owner_approved is not True or approved_version != intake_version:
        stage = "hold_approval"
    else:
        stage = "manual_review_only"
    return {"stage": stage, "checkout_enabled": False, "authoring_enabled": False, "delivery_enabled": False}
