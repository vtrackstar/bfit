import zipfile, xml.etree.ElementTree as ET
from pathlib import Path
p=Path("artifacts/plus-report-candidate/report.xlsx")
ns={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
with zipfile.ZipFile(p) as z:
    assert z.testzip() is None
    assert len(z.namelist())==7
    for name in z.namelist():
        if name.endswith((".xml",".rels")): ET.fromstring(z.read(name))
    book=ET.fromstring(z.read("xl/workbook.xml"))
    assert [s.attrib["name"] for s in book.findall(".//s:sheet",ns)]==["Overview","Recorded work","Coverage"]
    sheet=ET.fromstring(z.read("xl/worksheets/sheet2.xml"))
    assert "500" in [x.text for x in sheet.findall(".//s:v",ns)]
    last=ET.fromstring(z.read("xl/worksheets/sheet3.xml"))
    assert not last.findall(".//s:f",ns)
    assert any((x.text or "").startswith("=HYPERLINK") for x in last.findall(".//s:t",ns))
    assert not any(b"private-id" in z.read(n) or b"DO_NOT_EXPORT" in z.read(n) for n in z.namelist())
print("Independent ZIP CRC, workbook XML, numeric values, literal formula-like text and privacy verified")
