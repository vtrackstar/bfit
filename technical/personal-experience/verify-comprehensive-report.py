import zipfile, xml.etree.ElementTree as ET
from pathlib import Path
ns={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
for p in Path("artifacts/plus-report-candidate").glob("comprehensive*.xlsx"):
    with zipfile.ZipFile(p) as z:
        assert z.testzip() is None
        for name in z.namelist():
            if name.endswith((".xml",".rels")): ET.fromstring(z.read(name))
        book=ET.fromstring(z.read("xl/workbook.xml"))
        names=[s.attrib["name"] for s in book.findall(".//s:sheet",ns)]
        assert len(names)==17 and len(set(names))==17
        assert names[0]=="Executive summary" and names[-1]=="Interpretation"
        assert not any(ET.fromstring(z.read(n)).findall(".//s:f",ns) for n in z.namelist() if n.startswith("xl/worksheets/"))
        assert not any(b"internal-private-id" in z.read(n) for n in z.namelist())
        if p.stem=="comprehensive":
            sheet=ET.fromstring(z.read("xl/worksheets/sheet7.xml"))
            assert "10" in [x.text for x in sheet.findall(".//s:v",ns)]
        print(p.name, "17-sheet workbook independently verified")
