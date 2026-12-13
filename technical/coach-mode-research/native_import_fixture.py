"""Synthetic workbook fixture using standard-library OOXML, no additional packages."""
import sys, zipfile, io
from xml.sax.saxutils import escape
def fixture(kind):
    rows=[['Date','Session','Movement','Sets','Reps'],['2027-01-05','AM','Push-up','2','5'],['2027-01-05','PM','Squat','2','8'],['2027-01-06','AM','Row','2','6']]
    if kind=='extra':
        rows[0].append('Actual reps');rows[1].append('5')
    if kind=='mapped':
        rows.insert(3,['2027-01-05','MID','Mobility drill','1','6'])
        rows=[['Exercise','Repetitions','Workout Date','Time','Rounds']]+[[row[i] for i in (2,4,0,1,3)] for row in rows[1:]]
    if kind in ('advanced','bad_unit','bad_kind','bad_distance_load'):
        rows=[['Date','Session','Movement','Sets','Dose','Kind','Weight','Unit','Basis','Notes'],['2027-01-05','AM','Squat','2','5','sets-reps','60','kg','combined','Controlled'],['2027-01-05','MID','Isometric hold','1','30','sets-hold','','','',''],['2027-01-05','PM','Walk','1','12.5','sets-distance','10' if kind=='bad_distance_load' else '','kg' if kind=='bad_distance_load' else '','combined' if kind=='bad_distance_load' else '','']]
        if kind=='bad_unit': rows[1][7]='%'
        if kind=='bad_kind': rows[2][5]='seconds?'
    if kind=='bad_session':
        rows[1][1]='Evening?'
    ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    pack='http://schemas.openxmlformats.org/package/2006/relationships'
    wb=f'<workbook xmlns="{ns}" xmlns:r="{rel}"><sheets><sheet name="Training" sheetId="1" r:id="rId1"/></sheets></workbook>'
    rs=f'<Relationships xmlns="{pack}"><Relationship Id="rId1" Type="{rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'
    xml=[]
    for i,row in enumerate(rows,1):
        cells=[]
        for j,v in enumerate(row):
            addr=chr(65+j)+str(i)
            if kind=='formula' and addr=='E2':
                cells.append(f'<c r="{addr}"><f>1+4</f><v>5</v></c>')
            else:
                cells.append(f'<c r="{addr}" t="inlineStr"><is><t>{escape(v)}</t></is></c>')
        xml.append(f'<row r="{i}">'+''.join(cells)+'</row>')
    sheet=f'<worksheet xmlns="{ns}"><sheetData>'+''.join(xml)+'</sheetData></worksheet>'
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('xl/workbook.xml',wb);z.writestr('xl/_rels/workbook.xml.rels',rs);z.writestr('xl/worksheets/sheet1.xml',sheet)
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        z.writestr('_rels/.rels',f'<Relationships xmlns="{pack}"><Relationship Id="rId1" Type="{rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    return out.getvalue()
if __name__=='__main__':sys.stdout.buffer.write(fixture(sys.argv[1] if len(sys.argv)>1 else 'valid'))
