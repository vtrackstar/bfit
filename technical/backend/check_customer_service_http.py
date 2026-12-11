"""Offline transport contract qualification, no listening socket or real cookie."""
import io,json,hashlib
from .customer_service_http_candidate import create_customer_http,COOKIE,PATH,HOST,ORIGIN
from .customer_control_executor import HOLD

def main():
    token="a"*64;body=b'{"operation":"inspect"}';calls=[]
    valid=dict(status="receipt-verified",revision=1,digest="b"*64,releaseAdmission=False)
    result=[valid]
    def service(ref,request):
        calls.append((ref,request));return result[0]
    def call(app,changes=None,content=body):
        e={"REQUEST_METHOD":"POST","PATH_INFO":PATH,"QUERY_STRING":"","wsgi.url_scheme":"https","HTTP_HOST":HOST,"HTTP_ORIGIN":ORIGIN,"HTTP_SEC_FETCH_SITE":"same-origin","CONTENT_TYPE":"application/json","CONTENT_LENGTH":str(len(content)),"HTTP_COOKIE":COOKIE+"="+token,"wsgi.input":io.BytesIO(content)}
        e.update(changes or {})
        response=[]
        raw=b"".join(app(e,lambda status,headers:response.append((status,dict(headers)))))
        status,headers=response[0]
        assert headers["Cache-Control"]=="private, no-store" and "Set-Cookie" not in headers and "Access-Control-Allow-Origin" not in headers
        return int(status.split()[0]),json.loads(raw)
    assert call(create_customer_http())==(503,HOLD) and not calls
    app=create_customer_http(enabled=True,service=service)
    assert call(app)==(200,valid)
    assert calls==[(hashlib.sha256(token.encode()).hexdigest(),body.decode())]
    count=len(calls)
    for change,expected in [
        ({"REQUEST_METHOD":"GET"},405),({"PATH_INFO":PATH+"/other"},400),({"QUERY_STRING":"x=1"},400),
        ({"wsgi.url_scheme":"http"},400),({"HTTP_HOST":"other.invalid"},400),
        ({"HTTP_ORIGIN":"https://other.invalid"},403),({"HTTP_SEC_FETCH_SITE":"cross-site"},403),
        ({"HTTP_AUTHORIZATION":"Bearer fictional"},400),({"HTTP_TRANSFER_ENCODING":"chunked"},400),
        ({"HTTP_CONTENT_ENCODING":"gzip"},400),({"CONTENT_TYPE":"text/plain"},415),
        ({"HTTP_COOKIE":COOKIE+"="+token+"; "+COOKIE+"="+token},401),
        ({"HTTP_COOKIE":COOKIE+" ="+token},401),({"HTTP_COOKIE":""},401),
        ({"CONTENT_LENGTH":"0"},400),({"CONTENT_LENGTH":"8500001"},413),({"CONTENT_LENGTH":"99"},400),
    ]:
        assert call(app,change)==(expected,HOLD)
    assert len(calls)==count
    assert call(app,content=b"\xff")== (409,HOLD)
    assert len(calls)==count
    for bad in (dict(valid,rows=[]),dict(valid,releaseAdmission=True),dict(valid,digest="bad"),dict(valid,revision=True),HOLD):
        result[0]=bad
        assert call(app)==(409,HOLD)
    print("BFIT_CUSTOMER_HTTP_TRANSPORT_PASS; boundary_denials=18; response_denials=5; same_origin=true; hosted=false")
if __name__=="__main__":main()
