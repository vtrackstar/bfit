"""Offline, bounded extraction of selected FDC records. No downloads or release admission."""
import argparse
import csv
import hashlib
import io
import json
import re
import math
from pathlib import Path, PurePosixPath
from zipfile import ZipFile
from datetime import date

MAX_ZIP = 16 * 1024 * 1024
MAX_UNPACKED = 96 * 1024 * 1024
FIELDS = {1003:"g",1004:"g",1005:"g",1079:"g",1093:"mg",1008:"kcal",2047:"kcal",2048:"kcal"}
DATA_TYPES = {"foundation_food":"Foundation","sr_legacy_food":"SR Legacy","survey_fndds_food":"Survey (FNDDS)"}
STATES = {"raw","cooked","as-sold","prepared","unknown"}
csv.field_size_limit(1_000_000)

def require(ok, message):
    if not ok:
        raise ValueError(message)

def extract(archive, manifest):
    archive = Path(archive)
    require(archive.stat().st_size <= MAX_ZIP, "archive too large")
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    require(manifest.get("sha256") == digest, "archive hash mismatch")
    release = manifest.get("releaseMonth")
    require(isinstance(release,str) and re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])",release), "release month")
    require(manifest.get("sourceUrl") in (
      "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip",
      "https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_csv_2026-10-29.zip"), "source URL not in reviewed allowlist")
    expected_release = "2018-04" if "sr_legacy" in manifest["sourceUrl"] else "2026-10"
    expected_type = "sr_legacy_food" if expected_release == "2018-04" else "foundation_food"
    require(release == expected_release, "release/source mismatch")
    choices = manifest.get("records")
    require(isinstance(choices,list) and 0 < len(choices) <= 500, "select 1 to 500 food IDs")
    selected = {}
    for choice in choices:
        fid = choice.get("fdcId")
        require(type(fid) is int and 0 < fid < 2**53 and fid not in selected, "invalid/duplicate selected ID")
        require(choice.get("state") in STATES and isinstance(choice.get("description"),str) and choice["description"].strip(), "review food identity and state")
        require("energyNutrientId" in choice and choice["energyNutrientId"] in (None,1008,2047,2048), "explicit energy method required")
        require(choice["energyNutrientId"] in ((None,2047,2048) if expected_type == "foundation_food" else (None,1008)), "wrong energy method")
        selected[fid] = choice
    with ZipFile(archive) as z:
        infos = z.infolist()
        require(len(infos)<=200 and sum(i.file_size for i in infos)<=MAX_UNPACKED,"unpacked archive limit")
        require(all(not i.filename.startswith("/") and ".." not in PurePosixPath(i.filename).parts and "\\" not in i.filename for i in infos),"unsafe archive path")
        def table(name, columns):
            entries = [i for i in infos if PurePosixPath(i.filename).name == name and not i.is_dir()]
            require(len(entries)==1, "missing/duplicate table "+name)
            with z.open(entries[0]) as raw, io.TextIOWrapper(raw,encoding="utf-8-sig",newline="") as stream:
                reader=csv.DictReader(stream,strict=True)
                require(reader.fieldnames is not None and len(reader.fieldnames)==len(set(reader.fieldnames)) and set(columns)<=set(reader.fieldnames),"schema "+name)
                for row in reader:
                    require(None not in row and all(v is not None for v in row.values()),"malformed CSV row")
                    yield row
        units={}
        for row in table("nutrient.csv",["id","unit_name"]):
            nid=int(row["id"])
            if nid not in FIELDS: continue
            require(nid not in units and row["unit_name"].lower()==FIELDS[nid],"nutrient unit or duplicate definition")
            units[nid]=row["unit_name"]
        foods={}
        for row in table("food.csv",["fdc_id","data_type","description","publication_date"]):
            fid=int(row["fdc_id"])
            if fid not in selected: continue
            require(fid not in foods and row["data_type"]==expected_type and row["description"]==selected[fid]["description"],"food identity mismatch")
            pub=row["publication_date"]
            require(date.fromisoformat(pub).isoformat()==pub,"publication date")
            foods[fid]={"fdcId":fid,"dataType":DATA_TYPES[expected_type],"releaseDate":release,"publicationDate":pub,"description":row["description"],"state":selected[fid]["state"],"basisGrams":100,"energyNutrientId":selected[fid]["energyNutrientId"],"nutrients":[]}
        require(set(foods)==set(selected),"selected food missing")
        seen=set()
        evidence=[]
        for row in table("food_nutrient.csv",["id","fdc_id","nutrient_id","amount"]):
            fid,nid=int(row["fdc_id"]),int(row["nutrient_id"])
            if fid not in foods or nid not in FIELDS: continue
            require((fid,nid) not in seen and nid in units,"duplicate/missing nutrient definition")
            seen.add((fid,nid))
            value=row["amount"].strip()
            number=float(value) if value else None
            require(number is None or math.isfinite(number) and number>=0,"invalid amount")
            qualifiers={k:row[k] for k in ("loq","footnote","derivation_id") if row.get(k,"").strip()}
            # Preserve qualified evidence; explicit LOQ or footnote means unknown pending review.
            amount=None if any(k in qualifiers for k in ("loq","footnote")) else number
            foods[fid]["nutrients"].append({"nutrientId":nid,"unit":units[nid],"amount":amount})
            evidence.append({"fdcId":fid,"nutrientId":nid,"sourceRowId":row["id"],"rawAmount":value,"qualifiers":qualifiers})
        for fid,food in foods.items():
            choice=food["energyNutrientId"]
            require(choice is None or (fid,choice) in seen,"chosen energy absent")
            food["nutrients"].sort(key=lambda r:r["nutrientId"])
    return {"schema":1,"releaseAdmission":False,"status":"hold-for-record-review","sourceUrl":manifest["sourceUrl"],"archiveSha256":digest,"rows":[foods[fid] for fid in sorted(foods)],"evidence":sorted(evidence,key=lambda r:(r["fdcId"],r["nutrientId"]))}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive",type=Path);parser.add_argument("manifest",type=Path);parser.add_argument("output",type=Path)
    args=parser.parse_args()
    require(args.manifest.stat().st_size<=256_000,"manifest too large")
    result=extract(args.archive,json.loads(args.manifest.read_text(encoding="utf-8")))
    with args.output.open("x",encoding="utf-8") as f:
        json.dump(result,f,ensure_ascii=False,allow_nan=False,indent=2);f.write("\n")
    print(f"{len(result['rows'])} selected rows held for review; no publication")

if __name__=="__main__":
    main()
