"""Read-only, local synthetic API. No public deployment or production authentication."""
import os,secrets
from fastapi import FastAPI,HTTPException,Depends,Header,Request
from fastapi.responses import HTMLResponse
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from .store import connect,summarize
from technical.bfit.portfolio import inventory
from technical.bfit.dashboard import build
from technical.bfit.universal_builder import example

app=FastAPI(title="BFit synthetic local API",docs_url=None,redoc_url=None,openapi_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=["127.0.0.1","localhost","[::1]","testserver"])
@app.middleware("http")
async def no_cache(request:Request,call_next):
    response=await call_next(request)
    response.headers["Cache-Control"]="no-store"
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Content-Security-Policy"]="default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    return response
def authorize(authorization:str|None=Header(default=None)):
    token=os.environ.get("BFIT_SYNTHETIC_API_TOKEN","")
    if len(token)<32:raise HTTPException(503,"Local access not configured")
    if not authorization or not secrets.compare_digest(authorization.encode(),("Bearer "+token).encode()):
        raise HTTPException(401,"Authentication required",headers={"WWW-Authenticate":"Bearer"})
def envelope(data):
    return {"environment":"synthetic","production_enabled":False,"data":data}
@app.get("/health")
def health():
    return envelope({"status":"local_prototype"})
@app.get("/v1/catalog",dependencies=[Depends(authorize)])
def catalog():
    return envelope(list(inventory().values()))
@app.get("/v1/snapshot",dependencies=[Depends(authorize)])
def snapshot():
    try:
        with connect(reader=True) as db:return envelope(summarize(db))
    except Exception:
        raise HTTPException(503,"Synthetic database unavailable or reconciliation failed") from None
@app.get("/v1/bi/example",dependencies=[Depends(authorize)])
def bi():
    return envelope(build())
@app.get("/v1/programming/example",dependencies=[Depends(authorize)])
def programming():
    return envelope(example())
@app.get("/v1/portal",response_class=HTMLResponse,dependencies=[Depends(authorize)])
def portal():
    return HTMLResponse("<!doctype html><html lang='en'><meta charset='utf-8'><title>BFit local review</title><h1>BFit synthetic review portal</h1><p>Local fixture only. No customer account, payments or training delivery.</p><p>Authenticated read-only catalog, snapshot and example routes are available through the API.</p></html>")
if __name__=="__main__":
    import uvicorn
    uvicorn.run(app,host="127.0.0.1",port=8000)
