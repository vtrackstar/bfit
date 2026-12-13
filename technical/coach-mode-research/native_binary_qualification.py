"""Local fictional binary workbook qualification; requires openpyxl only to create fixture."""
import hashlib
import io
import json
import subprocess
import sys
import zipfile
from pathlib import Path
from openpyxl import Workbook
from native_inventory_cli import extract_native

w = Workbook()
s = w.active
s.title = 'Fictional group'
s.append(['Date', 'Session', 'Movement', 'Sets', 'Reps', 'Actual reps'])
s.append(['2027-01-04', 'AM', 'Squat', 3, 5, 0])
s['D3'] = '=1+1'
s.row_dimensions[3].hidden = True
w.create_sheet('Fictional archive').sheet_state = 'hidden'
w.worksheets[1]['A1'] = 'archive'
b = io.BytesIO()
w.save(b)
raw = b.getvalue()
result = extract_native(raw)

assert result['sourceFingerprint'] == hashlib.sha256(raw).hexdigest()
print('PASS native SHA256')
assert len(result['inventory']['sheets']) == 2
print('PASS both sheets inventoried')
assert result['inventory']['sheets'][1]['state'] == 'hidden'
print('PASS hidden sheet retained')
assert result['inventory']['sheets'][0]['visibility']['rows'] == [[3, 3]]
print('PASS hidden row retained')
cs = {c['address']: c for c in result['inventory']['sheets'][0]['cells']}
assert cs['F2']['value'] == '0' and cs['D3']['kind'] == 'formula' and cs['D3']['value'] is None
print('PASS zero vs formula missing cache')


def invoke(data):
    return subprocess.run([sys.executable, str(Path(__file__).with_name('native_inventory_cli.py'))], input=data, capture_output=True, timeout=30)


child = invoke(raw)
assert child.returncode == 0 and json.loads(child.stdout) == result
print('PASS actual stdin CLI')


def modify(fn):
    out = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as z, zipfile.ZipFile(out, 'w') as dest:
        parts = {n: z.read(n) for n in z.namelist()}
        fn(parts)
        for n, v in parts.items():
            dest.writestr(n, v)
    return out.getvalue()


def external(parts):
    p = 'xl/_rels/workbook.xml.rels'
    parts[p] = parts[p].replace(b'</Relationships>', b'<Relationship Id="evil" Type="https://example.invalid/type" Target="https://example.invalid" TargetMode="External"/></Relationships>')


def orphan(parts):
    parts['xl/worksheets/sheet99.xml'] = parts['xl/worksheets/sheet1.xml']


def macro(parts):
    parts['xl/vbaProject.bin'] = b'fictional'


def rich(parts):
    p = 'xl/worksheets/sheet1.xml'
    parts[p] = parts[p].replace(b'<is><t>Date</t></is>', b'<is><r><t>Date</t></r></is>')


for name, change in [('external relationship', external), ('unreferenced sheet', orphan), ('macro part', macro), ('rich text', rich)]:
    bad = modify(change)
    assert bad != raw
    child = invoke(bad)
    assert child.returncode == 1 and not child.stdout and b'Workbook held' in child.stderr, name
    print('PASS rejects ' + name)

child = invoke(b'not-a-workbook')
assert child.returncode == 1 and not child.stdout
print('PASS rejects invalid ZIP')
print('11/11 native binary assertions')
