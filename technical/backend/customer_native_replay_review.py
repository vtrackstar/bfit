"""Private customer-native history integrity review; no auth or write authority.

Caller must establish trusted same-account head and fetch a complete, consistent
generation-zero snapshot. This diagnostic is not an export endpoint, a native
semantic validator or proof of account identity. Never apply the output.
"""
import hashlib
import json
import re
import uuid

KEYS=frozenset(("bfit-first-pushup-v1","bfit-first-pullup-v1","bfit-first-pistol-squat-v1",
 "bfit-first-5k-dev-v1","bfit-glutes-v1","bfit-mobility-draft-v1",
 "bfit.conditioning.public.v1","bfit-50plus-v1","bfit-weekend-warrior-v1"))
MAX_EVENTS=1024  # diagnostic resource bound; longer histories HOLD, never truncate
MAX_ROWS_BYTES=262144
HEX=re.compile(r"[a-f0-9]{64}")

class ReviewHold(ValueError):
    pass

def require(ok):
    if not ok:
        raise ReviewHold("customer native history review held")

def sha(raw):
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()

def digest(x):
    return isinstance(x,str) and HEX.fullmatch(x) is not None

def strict(raw):
    def pairs(values):
        result={}
        for key,value in values:
            require(key not in result)
            result[key]=value
        return result
    def bad(_):
        raise ReviewHold("invalid JSON")
    return json.loads(raw,object_pairs_hook=pairs,parse_constant=bad)

def canonical(rows):
    require(isinstance(rows,list) and 1<=len(rows)<=9)
    seen=[]
    for row in rows:
        require(isinstance(row,list) and len(row)==2 and all(isinstance(x,str) for x in row))
        key,raw=row
        require(key in KEYS and key not in seen)
        seen.append(key)
        value=strict(raw)
        require(isinstance(value,dict) or (key=="bfit-mobility-draft-v1" and isinstance(value,list)))
    require(seen==sorted(seen))
    raw=json.dumps(rows,ensure_ascii=False,separators=(",",":"),allow_nan=False)
    require(len(raw.encode("utf-8"))<=MAX_ROWS_BYTES)
    return raw

def fields(row,keys):
    require(isinstance(row,dict) and set(row)==set(keys))

def number(value):
    return type(value) is int

def intent(value,prefix):
    require(isinstance(value,str) and value.startswith(prefix))
    suffix=value[len(prefix):]
    require(str(uuid.UUID(suffix))==suffix)

def replay(head,anchors,events,initial_receipt,*,trusted_revision,trusted_digest):
    """Return exact reconstructed raw row strings or fail closed.

    The trusted head must come from a separate authenticated authority. A
    matching digest only proves byte integrity, not clinical/training validity.
    Fingerprint shape is checked, not recomputed: historical session/consent
    authority is not available in the export. Caller must enforce those gates.
    """
    try:
        fields(head,("revision","generation","digest"))
        rev=head["revision"]
        require(number(rev) and 1<=rev<=MAX_EVENTS+1)
        require(number(head["generation"]) and head["generation"]==0)
        require(number(trusted_revision) and rev==trusted_revision)
        require(digest(trusted_digest) and head["digest"]==trusted_digest)
        require(isinstance(anchors,list) and isinstance(events,list))
        require(len(events)==rev-1 and len(anchors)==1+(rev-1)//16)
        by_rev={}
        for anchor in anchors:
            fields(anchor,("revision","digest","body"))
            r=anchor["revision"]
            require(number(r) and r not in by_rev and r in range(1,rev+1,16))
            require(digest(anchor["digest"]))
            by_rev[r]=anchor
        initial=by_rev[1]
        body=initial["body"]
        fields(body,("domain","revision","digest","rows"))
        require(body["domain"]=="customer-native-initial-v1" and type(body["revision"]) is int and body["revision"]==1)
        raw=canonical(body["rows"])
        current=sha(raw)
        require(current==body["digest"]==initial["digest"])
        fields(initial_receipt,("revision","intent","fingerprint","digest"))
        require(type(initial_receipt["revision"]) is int and initial_receipt["revision"]==1)
        require(initial_receipt["digest"]==current and digest(initial_receipt["fingerprint"]))
        intent(initial_receipt["intent"],"customer-native-link-v1:")
        rows=dict(body["rows"])
        seen=set()
        for expected,event in enumerate(events,2):
            fields(event,("revision","intent","base_digest","next_digest","fingerprint","body"))
            require(number(event["revision"]) and event["revision"]==expected)
            require(event["base_digest"]==current and digest(event["next_digest"]) and digest(event["fingerprint"]))
            intent(event["intent"],"customer-native-append-v1:")
            require(event["intent"] not in seen)
            seen.add(event["intent"])
            b=event["body"]
            require(isinstance(b,dict) and b.get("domain") in ("customer-native-row-replacement-v1","customer-native-family-addition-v1"))
            addition=b["domain"]=="customer-native-family-addition-v1"
            fields(b,("domain","revision","key","newBlobDigest","newRaw","sourceDigest") if addition else ("domain","revision","key","oldBlobDigest","newBlobDigest","newRaw","sourceDigest"))
            require(number(b["revision"]) and b["revision"]==expected)
            key=b["key"]
            require(isinstance(key,str) and key in KEYS and isinstance(b["newRaw"],str) and digest(b["sourceDigest"]))
            require(sha(b["newRaw"])==b["newBlobDigest"])
            if addition:
                require(key not in rows and len(rows)<9)
            else:
                require(key in rows and b["newRaw"]!=rows[key] and sha(rows[key])==b["oldBlobDigest"])
            rows[key]=b["newRaw"]
            new_rows=[[k,v] for k,v in sorted(rows.items())]
            raw=canonical(new_rows)
            current=sha(raw)
            require(current==event["next_digest"] and current!=event["base_digest"])
            if (expected-1)%16==0:
                anchor=by_rev[expected]
                require(anchor["digest"]==current)
                fields(anchor["body"],("revision","digest","rows"))
                require(type(anchor["body"]["revision"]) is int and anchor["body"]=={"revision":expected,"digest":current,"rows":new_rows})
        require(current==trusted_digest)
        return raw
    except ReviewHold:
        raise
    except (ValueError,TypeError,KeyError,UnicodeError,OverflowError,RecursionError) as exc:
        raise ReviewHold("customer native history review held") from None
