"""Disposable SQLite transaction prototype. No external integrations or real records.
Production Postgres/RLS, webhook verification and delivery provider idempotency remain separate.
"""
import sqlite3
import re
import json

SCHEMA = """
CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY, session_id TEXT NOT NULL UNIQUE,
  account_id TEXT NOT NULL, customer_id TEXT NOT NULL, price_id TEXT NOT NULL,
  offer_id TEXT NOT NULL, version TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0),
  route TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('accepted','paid','canceled'))
);
CREATE TABLE IF NOT EXISTS events (
  event_id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(order_id),
  payload TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outbox (
  order_id TEXT PRIMARY KEY REFERENCES orders(order_id),
  route TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('pending','review','delivered'))
);
"""
FIELDS = ('order_id','session_id','account_id','customer_id','price_id','offer_id','version','amount')
ROUTES = {'general','physical','athletic','sports','mobility','conditioning','weekend','glutes','assessment-private'}
def fixture_id(value):
    return isinstance(value,str) and re.fullmatch(r'SYN-[A-Za-z0-9_-]{1,100}',value) is not None

def connect(path):
    db=sqlite3.connect(path,timeout=10,isolation_level=None)
    db.row_factory=sqlite3.Row
    db.execute('PRAGMA foreign_keys=ON')
    db.executescript(SCHEMA)
    return db

def claim(db,event,*,fail_after_event=False):
    # Only synthetic, upstream-verified events. No real signed-event verification here.
    if not isinstance(event,dict) or not all(fixture_id(event.get(k)) for k in ('event_id','order_id','session_id','account_id','customer_id','price_id')):
        return 'hold-invalid'
    if event.get('verified') is not True or event.get('status')!='complete' or event.get('payment_status')!='paid' or event.get('currency')!='usd' or event.get('mode')!='payment' or type(event.get('quantity')) is not int or event['quantity']!=1 or type(event.get('amount')) is not int or event['amount']<=0 or event.get('payment_link') is not None:
        return 'hold-unverified'
    payload=json.dumps({k:event.get(k) for k in FIELDS},sort_keys=True,separators=(',',':'))
    db.execute('BEGIN IMMEDIATE')
    try:
        prior=db.execute('SELECT payload FROM events WHERE event_id=?',(event['event_id'],)).fetchone()
        if prior:
            db.rollback()
            return 'duplicate-event' if prior['payload']==payload else 'hold-event-conflict'
        order=db.execute('SELECT * FROM orders WHERE order_id=?',(event['order_id'],)).fetchone()
        if not order or any(event.get(k)!=order[k] for k in FIELDS) or order['route'] not in ROUTES:
            db.rollback()
            return 'hold-order-mismatch'
        if order['state']=='paid':
            db.rollback()
            return 'duplicate-order' if db.execute('SELECT 1 FROM outbox WHERE order_id=?',(order['order_id'],)).fetchone() else 'hold-reconciliation'
        if order['state']!='accepted':
            db.rollback()
            return 'hold-order-state'
        db.execute('INSERT INTO events VALUES (?,?,?)',(event['event_id'],order['order_id'],payload))
        if fail_after_event:
            raise RuntimeError('synthetic crash')
        db.execute("UPDATE orders SET state='paid' WHERE order_id=?",(order['order_id'],))
        db.execute("INSERT INTO outbox VALUES (?,?,'pending')",(order['order_id'],order['route']))
        db.commit()
        return 'claimed'
    except BaseException:
        db.rollback()
        raise

def uncertain_delivery(db,order_id):
    # Never automatically resend after unknown provider outcome.
    if not fixture_id(order_id): return False
    return db.execute("UPDATE outbox SET state='review' WHERE order_id=? AND state='pending'",(order_id,)).rowcount==1
