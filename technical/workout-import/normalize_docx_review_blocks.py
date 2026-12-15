"""Conservative DOCX table-to-review-row normalization; no program authority."""
ALIASES={
 "id":"sourceId","source id":"sourceId","date":"date","day":"day","week":"week","phase":"phase",
 "session":"session","session name":"session","exercise":"exercise","exercise name":"exercise",
 "movement":"exercise","movement name":"exercise","activity":"exercise","sets":"sets",
 "reps":"reps","load":"load","weight":"load","load unit":"loadUnit","weight unit":"loadUnit",
 "load basis":"loadBasis","side basis":"sideBasis","rest":"rest","rest unit":"restUnit",
 "tempo":"tempo","superset":"group","superset group":"group","group":"group",
 "equipment":"equipment","surface":"surface","protocol":"protocol","notes":"notes",
 "day type":"dayType","role":"role","training role":"role","kind":"kind","movement kind":"kind",
}
def _label(value):
    return " ".join(str(value or "").strip().lower().replace("_"," ").replace("-"," ").split())

def normalize_docx_review_blocks(document):
    if not isinstance(document,dict) or document.get("kind")!="docx":
        return {"disposition":"HOLD","reason":"invalid-docx-inventory","blocks":[],"authority":"none"}
    output=[]; all_issues=[]
    for block in document.get("blocks",[]):
        if block.get("kind")=="paragraph":
            text=block.get("text","")
            if text.strip():
                output.append({"kind":"paragraph-note","sourceBlock":block.get("index"),"style":block.get("style"),"text":text,"disposition":"REVIEW_REQUIRED"})
        elif block.get("kind")=="table":
            rows=block.get("rows",[])
            candidates=[]
            for ri,row in enumerate(rows[:25]):
                mapped={}
                for ci,cell in enumerate(row):
                    key=ALIASES.get(_label(cell.get("text")))
                    if key:
                        if key in mapped.values():
                            mapped=None; break
                        mapped[ci]=key
                if mapped is not None and set(mapped.values()).intersection({"exercise","dayType"}) and set(mapped.values()).intersection({"day","date","week","phase","session"}):
                    candidates.append((ri,mapped))
            if len(candidates)!=1:
                output.append({"kind":"table-review","sourceBlock":block.get("index"),"disposition":"HOLD","reason":"header-row-ambiguous-or-missing","sourceRows":rows})
                all_issues.append("DOCX_TABLE_HEADER_REQUIRES_REVIEW")
                continue
            header,mapped=candidates[0]; normalized=[]
            for ri,row in enumerate(rows[header+1:],start=header+1):
                source=[]; fields={}; issues=[]
                for ci,cell in enumerate(row):
                    raw=cell.get("text","")
                    source.append({"sourceBlock":block.get("index"),"sourceTableRow":ri,"row":ri,"column":ci+1,"header":mapped.get(ci),"raw":raw,"text":raw,"paragraphs":cell.get("paragraphs",[]),"span":cell.get("span","1"),"vertical_merge":cell.get("vertical_merge"),"nested_table":bool(cell.get("nested_table"))})
                    if not raw.strip(): continue
                    key=mapped.get(ci)
                    if key is None:
                        issues.append({"code":"UNMAPPED_DOCX_TABLE_CELL","row":ri,"column":ci})
                    else:
                        fields[key]=raw
                    if cell.get("nested_table") or cell.get("vertical_merge") is not None or str(cell.get("span","1"))!="1":
                        issues.append({"code":"COMPLEX_TABLE_CELL_REQUIRES_REVIEW","row":ri,"column":ci})
                if not any(x["text"].strip() for x in source):
                    normalized.append({"sourceRow":ri,"disposition":"BLANK_SOURCE_ROW","fields":{},"sourceCells":source})
                    continue
                if not fields.get("exercise") and _label(fields.get("dayType")) not in ("rest","blank","incomplete"):
                    issues.append({"code":"MISSING_EXERCISE_OR_EXPLICIT_DAY_TYPE","row":ri})
                normalized.append({"sourceRow":ri,"disposition":"HOLD" if issues else "REVIEW_REQUIRED","fields":fields,"sourceCells":source,"issues":issues})
                all_issues.extend(x["code"] for x in issues)
            output.append({"kind":"table-review","sourceBlock":block.get("index"),"headerRow":header,"rows":normalized,"disposition":"HOLD" if any(x["disposition"]=="HOLD" for x in normalized) else "REVIEW_REQUIRED"})
        else:
            output.append({"kind":"unsupported-review","sourceBlock":block.get("index"),"disposition":"HOLD"})
            all_issues.append("UNSUPPORTED_DOCX_BLOCK")
    if not output:
        return {"disposition":"HOLD","reason":"no-reviewable-content","blocks":[],"authority":"none"}
    return {"disposition":"HOLD" if all_issues else "REVIEW_REQUIRED","blocks":output,"issues":all_issues,"authority":"none"}
