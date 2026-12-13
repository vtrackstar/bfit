"""Fictional native XLSX regression; no actual coach/athlete records."""
import io
import json
import subprocess
import sys
import zipfile
from pathlib import Path
from openpyxl import load_workbook
from native_portable_plan import HEADER, SCHEMA, Hold, csv_text, read_workbook, write_workbook


def row(id, session, dose='5'):
    return ['bfit-typed-v2','fixture-org','fixture-plan','fixture-link','3','3',id,'active','2027-01-04',session,'1','main','Squat','sets-reps','3','3',dose,dose,'total','','','','','']


p = {'schema': SCHEMA, 'csv': csv_text([HEADER, row('fixture-a','fixture-am'), row('fixture-b','fixture-pm')]), 'days': [{'date':'2027-01-04','sessions':['fixture-am','fixture-pm']}]}
raw = write_workbook(p)
checks = []


def check(name, result):
    assert result, name
    checks.append(name)
    print('PASS '+name)


def edit(fn):
    w = load_workbook(io.BytesIO(raw))
    fn(w)
    out = io.BytesIO()
    w.save(out)
    return out.getvalue()


def reject(name, data):
    try:
        read_workbook(data)
    except (Hold, ValueError):
        check(name, True)
    else:
        raise AssertionError(name)


def modify(fn):
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(out, 'w') as d:
        parts = {n:z.read(n) for n in z.namelist()}
        fn(parts)
        for n,v in parts.items():
            d.writestr(n,v)
    return out.getvalue()


check('binary XLSX exact roundtrip', read_workbook(raw)==p)
check('openpyxl recognizes all three sheets', load_workbook(io.BytesIO(raw)).sheetnames==['Manifest','Prescriptions','SessionOrder'])


def update(w):
    w['Prescriptions']['Q3']=6
    w['Prescriptions']['R3']=6
    w['SessionOrder']['B2']=2
    w['SessionOrder']['B3']=1


edited = read_workbook(edit(update))
check('native numeric edit preserves typed CSV', edited['csv']==csv_text([HEADER,row('fixture-a','fixture-am'),row('fixture-b','fixture-pm','6')]))
check('native sequence edit preserves daily order', edited['days'][0]['sessions']==['fixture-pm','fixture-am'])
check('stable IDs unchanged', all(x in edited['csv'] for x in ['fixture-a','fixture-b']))
reject('formula held',edit(lambda w: setattr(w['Prescriptions']['Q3'],'value','=3+3')))
reject('numeric date held',edit(lambda w: setattr(w['Prescriptions']['I3'],'value',46391)))
reject('extra worksheet held',edit(lambda w: w.create_sheet('History')))
reject('hidden sheet held',edit(lambda w: setattr(w['SessionOrder'],'sheet_state','hidden')))
reject('hidden row held',edit(lambda w: setattr(w['Prescriptions'].row_dimensions[2],'hidden',True)))
reject('hidden column held',edit(lambda w: setattr(w['Prescriptions'].column_dimensions['Q'],'hidden',True)))
reject('merged cells held',edit(lambda w: w['Prescriptions'].merge_cells('Q2:R2')))
reject('extra column held',edit(lambda w: setattr(w['Prescriptions']['Y2'],'value','actual')))
reject('duplicate daily sequence held',edit(lambda w: setattr(w['SessionOrder']['B3'],'value',1)))
reject('unknown session held',edit(lambda w: setattr(w['SessionOrder']['C3'],'value','fixture-other')))
reject('missing session held',edit(lambda w: w['SessionOrder'].delete_rows(3)))
reject('missing prescription while order remains held',edit(lambda w: w['Prescriptions'].delete_rows(3)))
reject('duplicate prescription ID held',edit(lambda w: setattr(w['Prescriptions']['G3'],'value','fixture-a')))
reject('macro part held',modify(lambda parts: parts.update({'xl/vbaProject.bin':b'fictional'})))
reject('orphan sheet held',modify(lambda parts: parts.update({'xl/worksheets/sheet9.xml':parts['xl/worksheets/sheet1.xml']})))
reject('invalid zip held', b'not a workbook')
cli = Path(__file__).with_name('native_portable_plan.py')
child = subprocess.run([sys.executable,str(cli),'write'], input=json.dumps(p).encode(),capture_output=True,timeout=30)
check('native write subprocess', child.returncode==0 and read_workbook(child.stdout)==p)
child = subprocess.run([sys.executable,str(cli),'read'],input=raw,capture_output=True,timeout=30)
check('native read subprocess',child.returncode==0 and json.loads(child.stdout)==p)
child = subprocess.run([sys.executable,str(cli),'read'],input=b'invalid',capture_output=True,timeout=30)
check('invalid subprocess emits no private payload',child.returncode==1 and not child.stdout)
print(f'{len(checks)}/{len(checks)} native checks')
# Optional exact fictional output transfer to independent JS qualification.
if '--emit-fixture' in sys.argv:
    print(json.dumps({'original':p,'edited':edited},separators=(',',':')))
