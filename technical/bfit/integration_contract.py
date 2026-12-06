"""Synthetic preflight for provider event identity and exact revision review. No network."""
from dataclasses import dataclass
from .coach_registry import nonblank
import sqlite3

@dataclass(frozen=True)
class Event:
    environment:str
    provider:str
    event_id:str
    payload_digest:str
    verified:bool=False

def replay_review(events):
    seen={};duplicates=0
    for e in events:
        if e.environment!="sandbox" or e.verified is not True or not all(nonblank(v) for v in (e.provider,e.event_id,e.payload_digest)):
            return {"status":"hold_unverified_or_live_event","auto_action":False}
        k=(e.environment,e.provider,e.event_id)
        if k in seen:
            if seen[k]!=e.payload_digest:return {"status":"hold_conflicting_duplicate","auto_action":False}
            duplicates+=1
        else:seen[k]=e.payload_digest
    return dict(status="fictional_replay_review",unique=len(seen),duplicates=duplicates,auto_action=False)


def prepare_notification_store(db):
    """Install the local Sandbox claim tables. The live Zapier workflow does not use them."""
    db.executescript("""
        CREATE TABLE IF NOT EXISTS notification_events (
            provider TEXT NOT NULL, event_id TEXT NOT NULL, digest TEXT NOT NULL,
            order_id TEXT NOT NULL, kind TEXT NOT NULL,
            PRIMARY KEY(provider,event_id)
        );
        CREATE TABLE IF NOT EXISTS notification_claims (
            order_id TEXT NOT NULL, kind TEXT NOT NULL, event_id TEXT NOT NULL,
            state TEXT NOT NULL CHECK(state IN ('reserved','sent','uncertain')),
            receipt TEXT,
            PRIMARY KEY(order_id,kind)
        );
    """)


def reserve_notification(db, event, *, order_id, kind, paid_verified, response_matched=None):
    """Atomically claim a send by order and purpose before a provider call."""
    out = {"send_allowed": False}
    blocked = (event.environment != "sandbox" or event.verified is not True or paid_verified is not True
               or kind not in ("acknowledgement", "questionnaire_reminder")
               or not all(nonblank(v) for v in (event.provider, event.event_id, event.payload_digest, order_id))
               or kind == "questionnaire_reminder" and response_matched is not False)
    if blocked:
        return out | {"status": "hold_unverified_order_or_response"}
    binding = (event.payload_digest, order_id, kind)
    try:
        # Using the first write to acquire SQLite's write lock serializes overlapping events.
        with db:
            db.execute("""
                INSERT INTO notification_events VALUES (?,?,?,?,?)
                ON CONFLICT(provider,event_id) DO NOTHING
            """, (event.provider, event.event_id, *binding))
            prior = db.execute("""
                SELECT digest,order_id,kind FROM notification_events WHERE provider=? AND event_id=?
            """, (event.provider, event.event_id)).fetchone()
            if tuple(prior) != binding:
                return out | {"status": "hold_conflicting_event"}
            claim = db.execute("""
                INSERT INTO notification_claims VALUES (?,?,?,'reserved',NULL)
                ON CONFLICT(order_id,kind) DO NOTHING
            """, (order_id, kind, event.event_id))
            if claim.rowcount == 1:
                return {"status": "reserved", "send_allowed": True}
            state = db.execute("SELECT state FROM notification_claims WHERE order_id=? AND kind=?",
                               (order_id, kind)).fetchone()[0]
            return out | {"status": "already_sent" if state == "sent" else "reconcile_existing_claim"}
    except sqlite3.OperationalError:
        return out | {"status": "hold_store_unavailable"}


def record_notification_result(db, *, order_id, kind, event_id, receipt=None):
    """A missing or ambiguous delivery result blocks retry until the owner reconciles the mailbox."""
    state = "sent" if nonblank(receipt) else "uncertain"
    with db:
        result = db.execute("""
            UPDATE notification_claims SET state=?, receipt=?
            WHERE order_id=? AND kind=? AND event_id=? AND state='reserved'
              AND (? IS NULL OR NOT EXISTS(SELECT 1 FROM notification_claims WHERE receipt=?))
        """, (state, receipt if state == "sent" else None, order_id, kind, event_id,
              receipt if state == "sent" else None,receipt if state == "sent" else None))
    return state if result.rowcount == 1 else "hold_missing_or_resolved_claim"

def delivery_review(*,payment_verified=False,intake_accepted=False,safety="unknown",plan_digest=None,review_digest=None,recipient_verified=False,scope_verified=False):
    out=dict(delivery_enabled=False,production_enabled=False)
    if safety!="normal":return out|{"status":"hold_safety"}
    if not all(v is True for v in (payment_verified,intake_accepted,recipient_verified,scope_verified)):
        return out|{"status":"hold_unverified_source"}
    if not nonblank(plan_digest) or plan_digest!=review_digest:return out|{"status":"hold_stale_review"}
    return out|{"status":"fictional_manual_review_only"}


# Local Sandbox only. These tables are not the operational workbook.
def prepare_paid_support_store(db):
    db.executescript("""
        CREATE TABLE IF NOT EXISTS paid_support_claims (
            order_id TEXT NOT NULL, sequence_instance_id TEXT NOT NULL,
            kind TEXT NOT NULL, week_index INTEGER NOT NULL,
            state TEXT NOT NULL CHECK(state IN ('reserved','sent','uncertain')),
            receipt TEXT, PRIMARY KEY(order_id,sequence_instance_id,kind,week_index)
        );
        CREATE TABLE IF NOT EXISTS paid_reward_claims (
            buyer_id TEXT NOT NULL, campaign_id TEXT NOT NULL,
            order_id TEXT NOT NULL,
            state TEXT NOT NULL CHECK(state IN ('reserved','issued','uncertain')),
            receipt TEXT, PRIMARY KEY(buyer_id,campaign_id)
        );
    """)


def reserve_paid_support(db, *, environment, order_id, sequence_instance_id, kind,
                         week_index, duration_weeks, snapshot_ready=False):
    """Reserve one fictional event. Copy version never creates a new send key."""
    denied = {"sandbox_reserved": False, "send_allowed": False}
    if (environment != "sandbox" or snapshot_ready is not True
        or not all(nonblank(x) for x in (order_id, sequence_instance_id))
        or type(week_index) is not int or type(duration_weeks) is not int
        or duration_weeks not in (4,8,12) or not 0 <= week_index <= duration_weeks
        or kind != ("welcome" if week_index == 0 else
                    "final" if week_index == duration_weeks else "weekly")):
        return denied | {"status": "hold_unverified_event"}
    key = (order_id,sequence_instance_id,kind,week_index)
    try:
        with db:
            # The first write obtains the database write lock before checking
            # earlier sequences. Do not split this into a read then a write.
            cur = db.execute("""INSERT INTO paid_support_claims
                                SELECT ?,?,?,?,'reserved',NULL
                                WHERE NOT EXISTS (
                                  SELECT 1 FROM paid_support_claims
                                  WHERE order_id=? AND sequence_instance_id<>?
                                ) ON CONFLICT DO NOTHING""",
                             (*key,order_id,sequence_instance_id))
            other = db.execute("""SELECT 1 FROM paid_support_claims
                                WHERE order_id=? AND sequence_instance_id<>?
                                LIMIT 1""",(order_id,sequence_instance_id)).fetchone()
            if other:
                return denied | {"status":"hold_prior_sequence"} 
            if cur.rowcount == 1:
                return denied | {"status":"reserved","sandbox_reserved":True}
            state = db.execute("""SELECT state FROM paid_support_claims WHERE
                      order_id=? AND sequence_instance_id=? AND kind=? AND week_index=?""",key).fetchone()[0]
            return denied | {"status":"already_sent" if state=="sent" else "reconcile_existing_claim"}
    except sqlite3.OperationalError:
        return denied | {"status":"hold_store_unavailable"}


def finish_paid_support(db, *, key, receipt=None):
    state = "sent" if nonblank(receipt) else "uncertain"
    with db:
        result=db.execute("""UPDATE paid_support_claims SET state=?,receipt=?
          WHERE order_id=? AND sequence_instance_id=? AND kind=? AND week_index=?
            AND state='reserved'
            AND (? IS NULL OR NOT EXISTS(SELECT 1 FROM paid_support_claims WHERE receipt=?))""",
            (state,receipt if state=="sent" else None,*key,
             receipt if state=="sent" else None,receipt if state=="sent" else None))
    return state if result.rowcount==1 else "hold_missing_or_resolved_claim"


def reserve_paid_reward(db, *, environment, buyer_id, campaign_id, order_id,
                        completion_reviewed=False, owner_approved=False,
                        paid_verified=False, coaching_accepted=False,
                        terms_verified=False, prior_reward_clear=False):
    """One fictional reservation per buyer/campaign, irrespective of order."""
    denied={"sandbox_reserved":False,"coupon_authorized":False}
    if (environment!="sandbox" or not all(nonblank(x) for x in (buyer_id,campaign_id,order_id))
        or not all(x is True for x in (completion_reviewed,owner_approved,paid_verified,
                                      coaching_accepted,terms_verified,prior_reward_clear))):
        return denied | {"status":"hold_unverified_reward"}
    try:
        with db:
            # The current approved-in-principle offer is once per buyer,
            # not once per arbitrary campaign string. Hold older claims.
            cur=db.execute("""INSERT INTO paid_reward_claims
                              SELECT ?,?,?,'reserved',NULL WHERE NOT EXISTS
                                (SELECT 1 FROM paid_reward_claims WHERE buyer_id=? AND campaign_id<>?)
                              ON CONFLICT DO NOTHING""",(buyer_id,campaign_id,order_id,buyer_id,campaign_id))
            if db.execute("SELECT 1 FROM paid_reward_claims WHERE buyer_id=? AND campaign_id<>?",
                          (buyer_id,campaign_id)).fetchone():
                return denied | {"status":"hold_prior_campaign"}
            if cur.rowcount==1:
                return denied | {"status":"reserved","sandbox_reserved":True}
            state=db.execute("SELECT state FROM paid_reward_claims WHERE buyer_id=? AND campaign_id=?",
                             (buyer_id,campaign_id)).fetchone()[0]
            return denied | {"status":"already_issued" if state=="issued" else "reconcile_existing_claim"}
    except sqlite3.OperationalError:
        return denied | {"status":"hold_store_unavailable"}


def finish_paid_reward(db, *, buyer_id, campaign_id, receipt=None):
    state="issued" if nonblank(receipt) else "uncertain"
    with db:
        result=db.execute("""UPDATE paid_reward_claims SET state=?,receipt=?
            WHERE buyer_id=? AND campaign_id=? AND state='reserved'
            AND (? IS NULL OR NOT EXISTS(SELECT 1 FROM paid_reward_claims WHERE receipt=?))""",
            (state,receipt if state=="issued" else None,buyer_id,campaign_id,
             receipt if state=="issued" else None,receipt if state=="issued" else None))
    return state if result.rowcount==1 else "hold_missing_or_resolved_claim"


# Sandbox-only owner-reviewed reconciliation. These functions can confirm a
# matched positive receipt; they never reset a reservation or authorize retry.
# The caller must supply independently checked evidence, not a guessed receipt.
def reconcile_notification_receipt(db, *, environment, order_id, kind, event_id,
                                   receipt, owner_reviewed=False, exact_match=False):
    if (environment!="sandbox" or kind not in ("acknowledgement","questionnaire_reminder")
        or not all(nonblank(x) for x in (order_id,event_id,receipt))
        or owner_reviewed is not True or exact_match is not True):
        return "hold_unverified_receipt"
    try:
        with db:
            cur=db.execute("""UPDATE notification_claims SET state='sent',receipt=?
                WHERE order_id=? AND kind=? AND event_id=?
                  AND state IN ('reserved','uncertain')
                  AND NOT EXISTS(SELECT 1 FROM notification_claims
                    WHERE receipt=?)""",(receipt,order_id,kind,event_id,receipt))
            if cur.rowcount==1:
                return "sent"
            prior=db.execute("""SELECT state,receipt,event_id FROM notification_claims
              WHERE order_id=? AND kind=?""",(order_id,kind)).fetchone()
            if prior and tuple(prior)==("sent",receipt,event_id):
                return "already_reconciled"
            return "hold_conflicting_or_missing_claim"
    except sqlite3.OperationalError:
        return "hold_store_unavailable"


def reconcile_paid_support_receipt(db, *, environment, key, receipt,
                                    owner_reviewed=False, exact_match=False):
    if (environment!="sandbox" or not isinstance(key,(tuple,list)) or len(key)!=4
        or not all(nonblank(x) for x in key[:3]) or type(key[3]) is not int
        or not nonblank(receipt) or owner_reviewed is not True or exact_match is not True):
        return "hold_unverified_receipt"
    try:
        with db:
            cur=db.execute("""UPDATE paid_support_claims SET state='sent',receipt=?
                WHERE order_id=? AND sequence_instance_id=? AND kind=? AND week_index=?
                  AND state IN ('reserved','uncertain')
                  AND NOT EXISTS(SELECT 1 FROM paid_support_claims WHERE receipt=?)""",
                (receipt,*key,receipt))
            if cur.rowcount==1:
                return "sent"
            prior=db.execute("""SELECT state,receipt FROM paid_support_claims
              WHERE order_id=? AND sequence_instance_id=? AND kind=? AND week_index=?""",key).fetchone()
            if prior and tuple(prior)==("sent",receipt):
                return "already_reconciled"
            return "hold_conflicting_or_missing_claim"
    except sqlite3.OperationalError:
        return "hold_store_unavailable"


def reconcile_paid_reward_receipt(db, *, environment, buyer_id, campaign_id, order_id,
                                receipt, owner_reviewed=False, exact_match=False):
    """Confirm a positive matching test receipt, never reset or authorize issuance."""
    if (environment!="sandbox" or not all(nonblank(x) for x in (buyer_id,campaign_id,order_id,receipt))
        or owner_reviewed is not True or exact_match is not True):
        return "hold_unverified_receipt"
    try:
        with db:
            cur=db.execute("""UPDATE paid_reward_claims SET state='issued',receipt=?
                WHERE buyer_id=? AND campaign_id=? AND order_id=?
                  AND state IN ('reserved','uncertain')
                  AND NOT EXISTS(SELECT 1 FROM paid_reward_claims WHERE receipt=?)""",
                (receipt,buyer_id,campaign_id,order_id,receipt))
            if cur.rowcount==1:
                return "issued"
            prior=db.execute("""SELECT state,receipt,order_id FROM paid_reward_claims
              WHERE buyer_id=? AND campaign_id=?""",(buyer_id,campaign_id)).fetchone()
            if prior and tuple(prior)==("issued",receipt,order_id):
                return "already_reconciled"
            return "hold_conflicting_or_missing_claim"
    except sqlite3.OperationalError:
        return "hold_store_unavailable"
