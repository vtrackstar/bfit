"""Conservative XLSX table-to-review-row normalization.

This does not create native programs or write records. It recognizes a single
unambiguous vertical header row, retains all source cells, and holds ambiguity.
"""
import re

ALIASES = {
    "id":"sourceId", "row id":"sourceId", "source id":"sourceId",
    "date":"date", "day":"day", "week":"week", "phase":"phase",
    "session":"session", "session name":"session",
    "exercise":"exercise", "exercise name":"exercise", "movement":"exercise",
    "movement name":"exercise", "activity":"exercise",
    "sets":"sets", "sets min":"setsMin", "sets max":"setsMax",
    "reps":"reps", "reps min":"repsMin", "reps max":"repsMax",
    "load":"load", "weight":"load", "load unit":"loadUnit",
    "weight unit":"loadUnit", "load basis":"loadBasis",
    "weight basis":"loadBasis", "load min":"loadMin", "load max":"loadMax",
    "side basis":"sideBasis", "rest":"rest", "rest unit":"restUnit",
    "tempo":"tempo", "superset":"group", "superset group":"group",
    "pairing":"group", "exercise group":"group", "group":"group",
    "equipment":"equipment", "surface":"surface", "protocol":"protocol",
    "notes":"notes", "day type":"dayType", "role":"role",
    "training role":"role", "kind":"kind", "movement kind":"kind",
}
CELL = re.compile(r"^([A-Z]{1,3})([1-9][0-9]*)$")

def _column(letters):
    n=0
    for char in letters:
        n=n*26+ord(char)-64
    return n

def _hidden(index, ranges):
    return any(start <= index <= end for start,end in ranges)

def normalize_xlsx_sheet(sheet, max_header_rows=25, default_session_label=None):
    """Return source-located review rows; never guesses a program or session."""
    if not isinstance(sheet,dict) or sheet.get("state","visible")!="visible":
        return {"disposition":"HOLD","reason":"sheet-not-visible","rows":[],"authority":"none"}
    visibility=sheet.get("visibility") or {}
    if visibility.get("complete") is not True:
        return {"disposition":"HOLD","reason":"visibility-unknown","rows":[],"authority":"none"}
    cells={}
    for cell in sheet.get("cells",[]):
        match=CELL.fullmatch(cell.get("address",""))
        if not match: return {"disposition":"HOLD","reason":"invalid-cell-coordinate","rows":[],"authority":"none"}
        row=int(match.group(2)); col=_column(match.group(1))
        if (row,col) in cells: return {"disposition":"HOLD","reason":"duplicate-cell","rows":[],"authority":"none"}
        cells[(row,col)]=cell
    hidden_rows=visibility.get("rows",[])
    hidden_cols=visibility.get("columns",[])
    if any(not isinstance(x,list) or len(x)!=2 or not all(isinstance(n,int) for n in x) or x[0]<1 or x[1]<x[0] for x in hidden_rows+hidden_cols):
        return {"disposition":"HOLD","reason":"invalid-visibility-map","rows":[],"authority":"none"}
    last_row=max((r for r,c in cells),default=0)
    last_col=max((c for r,c in cells),default=0)
    header_candidates=[]
    for row in range(1,min(last_row,max_header_rows)+1):
        row_cells={c:v for (r,c),v in cells.items() if r==row and v.get("value") not in (None,"")}
        if not row_cells or _hidden(row,hidden_rows): continue
        mapped={}
        invalid=False
        for col,cell in row_cells.items():
            if cell.get("kind")!="literal":
                invalid=True; break
            label=" ".join(str(cell.get("value","")).strip().lower().replace("_"," ").replace("-"," ").split())
            key=ALIASES.get(label)
            if key:
                if key in mapped.values(): invalid=True; break
                mapped[col]=key
        if invalid: continue
        keys=set(mapped.values())
        if keys.intersection({"exercise","dayType"}) and (keys.intersection({"day","date","week","phase","session"}) or
                isinstance(default_session_label,str) and default_session_label.strip()):
            header_candidates.append((row,mapped))
    if len(header_candidates)!=1:
        return {"disposition":"HOLD","reason":"header-row-ambiguous-or-missing","rows":[],"authority":"none"}
    header_row,mapped=header_candidates[0]
    mapped_cols=set(mapped)
    # Merged title bands above the selected header are harmless; merged cells
    # intersecting the table itself remain held for explicit user review.
    for merge in sheet.get("merges",[]):
        match=re.fullmatch(r"([A-Z]{1,3})([1-9][0-9]*):([A-Z]{1,3})([1-9][0-9]*)",str(merge))
        if not match:
            return {"disposition":"HOLD","reason":"invalid-merge-range","rows":[],"authority":"none"}
        r1,r2=int(match.group(2)),int(match.group(4))
        c1,c2=_column(match.group(1)),_column(match.group(3))
        if r2>=header_row and any(c1<=col<=c2 for col in mapped_cols):
            return {"disposition":"HOLD","reason":"merged-layout-requires-review","rows":[],"authority":"none"}
    if any(_hidden(c,hidden_cols) for c in mapped_cols):
        return {"disposition":"HOLD","reason":"mapped-column-hidden","rows":[],"authority":"none"}
    # A merged range anywhere across the selected table is not flattened automatically.
    if any(_hidden(r,hidden_rows) for r in range(header_row+1,last_row+1)):
        hidden_data_rows=[r for r in range(header_row+1,last_row+1) if _hidden(r,hidden_rows)]
    else: hidden_data_rows=[]
    rows=[]; issues=[]
    for row_num in range(header_row+1,last_row+1):
        row_cells={c:v for (r,c),v in cells.items() if r==row_num}
        if _hidden(row_num,hidden_rows):
            rows.append({"sourceRow":row_num,"disposition":"HIDDEN_SOURCE_ROW","fields":{},"sourceCells":[{"address":v["address"],"column":col,"header":mapped.get(col),"raw":v.get("value"),"kind":v.get("kind"),"cellType":v.get("type"),"formula":v.get("formula")} for col,v in sorted(row_cells.items())]})
            continue
        source=[{"address":v["address"],"column":col,"header":mapped.get(col),"raw":v.get("value"),"kind":v.get("kind"),"formula":v.get("formula")} for col,v in sorted(row_cells.items())]
        populated=[v for v in row_cells.values() if v.get("value") not in (None,"") or v.get("kind")=="formula"]
        if not populated:
            rows.append({"sourceRow":row_num,"disposition":"BLANK_SOURCE_ROW","fields":{},"sourceCells":source})
            continue
        fields={}; row_issues=[]
        for col,cell in row_cells.items():
            if cell.get("value") in (None,"") and cell.get("kind")!="formula": continue
            if cell.get("kind")!="literal":
                row_issues.append({"code":"FORMULA_OR_ERROR_REQUIRES_REVIEW","address":cell["address"]})
                continue
            key=mapped.get(col)
            if key is None:
                row_issues.append({"code":"UNMAPPED_COLUMN_VALUE","address":cell["address"]})
                continue
            fields[key]=cell.get("value")
        if not fields.get("exercise") and str(fields.get("dayType","")).lower() not in ("rest","blank","incomplete"):
            row_issues.append({"code":"MISSING_EXERCISE_OR_EXPLICIT_DAY_TYPE","address":None})
        rows.append({"sourceRow":row_num,"disposition":"HOLD" if row_issues else "REVIEW_REQUIRED","fields":fields,"sourceCells":source,"issues":row_issues})
        issues.extend(row_issues)
    if not rows:
        return {"disposition":"HOLD","reason":"no-rows-after-header","headerRow":header_row,"rows":[],"authority":"none"}
    return {"disposition":"HOLD" if issues else "REVIEW_REQUIRED","sheetName":sheet.get("name"),"headerRow":header_row,"headerMap":[{"column":c,"field":mapped[c],"address":cells[(header_row,c)]["address"]} for c in sorted(mapped)],"rows":rows,"issues":issues,"hiddenRowsRetained":hidden_data_rows,"authority":"none"}
