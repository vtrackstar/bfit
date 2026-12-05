"""Run a disposable fictional example, with no external side effects."""
import json
from .core import database, load_catalog

def demo():
    with database() as conn:
        count = load_catalog(conn)
        product = conn.execute("SELECT * FROM catalog WHERE family='program' AND product_key='mobility'").fetchone()
        conn.execute("INSERT INTO synthetic_orders(order_id,family,product_key,catalog_version,quote_cents,currency) VALUES (?,?,?,?,?,?)",
                     ("SYN-order-1",product["family"],product["product_key"],product["catalog_version"],product["price_cents"],product["currency"]))
        conn.execute("INSERT INTO synthetic_payments VALUES (?,?,?,?,?,?,?)",
                     ("SYN-order-1","SYN-event-1","SYN-pay-1",product["price_cents"],0,150,"USD"))
        conn.executemany("INSERT INTO synthetic_work VALUES (?,?,?,?)",
                         [("SYN-work-1","SYN-order-1","intake",10),("SYN-work-2","SYN-order-1","authoring",20)])
        return {"environment":"synthetic","catalog_rows":count,"enabled_sales":0,
                "metrics":[dict(r) for r in conn.execute("SELECT * FROM synthetic_order_metrics")]}

if __name__ == "__main__":
    print(json.dumps(demo(),indent=2))
