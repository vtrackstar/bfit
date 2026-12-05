"""Read-only, local synthetic API. No public deployment or production authentication."""
from fastapi import FastAPI,HTTPException
from .store import connect,summarize
from technical.bfit.portfolio import inventory
from technical.bfit.dashboard import build
from technical.bfit.universal_builder import example

app=FastAPI(title="BFit synthetic local API",docs_url=None,redoc_url=None,openapi_url=None)
def envelope(data):
    return {"environment":"synthetic","production_enabled":False,"data":data}
@app.get("/health")
def health():
    return envelope({"status":"local_prototype"})
@app.get("/v1/catalog")
def catalog():
    return envelope(list(inventory().values()))
@app.get("/v1/snapshot")
def snapshot():
    try:
        with connect() as db:return envelope(summarize(db))
    except Exception:
        raise HTTPException(503,"Synthetic database unavailable or reconciliation failed") from None
@app.get("/v1/bi/example")
def bi():
    return envelope(build())
@app.get("/v1/programming/example")
def programming():
    return envelope(example())
if __name__=="__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=8000)
