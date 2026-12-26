import re, zipfile, xml.etree.ElementTree as ET
from pathlib import Path
ns={"s":"http://schemas.openxmlformats.org/spreadsheetml/2006/main","c":"http://schemas.openxmlformats.org/drawingml/2006/chart","xdr":"http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing","r":"http://schemas.openxmlformats.org/officeDocument/2006/relationships","p":"http://schemas.openxmlformats.org/package/2006/relationships"}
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
        # Native chart references must resolve to visible cells on the same
        # workbook, and cached values must match those cells exactly.
        chart_files=[n for n in z.namelist() if re.fullmatch(r"xl/charts/chart\d+\.xml",n)]
        if p.stem=="comprehensive":
            assert len(chart_files)==4, chart_files
            overview=ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
            assert overview.find("s:drawing",ns).attrib["{"+ns["r"]+"}id"]=="rId1"
            drawing=ET.fromstring(z.read("xl/drawings/drawing1.xml"))
            assert len(drawing.findall("xdr:twoCellAnchor",ns))==len(chart_files)
            rels=ET.fromstring(z.read("xl/drawings/_rels/drawing1.xml.rels"))
            assert len(rels.findall("p:Relationship",ns))==len(chart_files)
            source={c.attrib["r"]:c for c in overview.findall(".//s:c",ns)}
            kinds=[]
            for name in chart_files:
                chart=ET.fromstring(z.read(name))
                scatter=chart.find(".//c:scatterChart",ns)
                bar=chart.find(".//c:barChart",ns)
                assert (scatter is None)!=(bar is None)
                kinds.append("scatter" if scatter is not None else "bar")
                if scatter is not None:
                    assert scatter.find("c:scatterStyle",ns).attrib["val"]=="marker"
                assert chart.find(".//c:dispBlanksAs",ns).attrib["val"]=="gap"
                for kind in ("numRef","strRef"):
                    for ref in chart.findall(".//c:"+kind,ns):
                        match=re.fullmatch(r"'Executive summary'!\$([ABC])\$(\d+):\$\1\$(\d+)",ref.find("c:f",ns).text)
                        assert match,ref.find("c:f",ns).text
                        col,first,last=match.groups()
                        points=ref.findall(".//c:pt",ns)
                        assert len(points)==int(last)-int(first)+1
                        for i,point in enumerate(points):
                            cell=source[col+str(int(first)+i)]
                            assert point.attrib["idx"]==str(i)
                            cached=point.find("c:v",ns).text
                            if kind=="numRef":
                                assert float(cached)==float(cell.find("s:v",ns).text)
                            else:
                                assert cached==cell.find("s:is/s:t",ns).text
            assert kinds.count("scatter")==1 and kinds.count("bar")==3
        else:
            assert not chart_files
            assert "xl/drawings/drawing1.xml" not in z.namelist()
        assert not any(n.startswith("xl/externalLinks/") for n in z.namelist())
        print(p.name, "17-sheet workbook and "+str(len(chart_files))+" native charts independently verified")

# Check the imported variant independently of the two original 17-sheet cases.
with zipfile.ZipFile("artifacts/plus-report-candidate/imported.xlsx") as z:
    assert z.testzip() is None
    sheets = ET.fromstring(z.read("xl/workbook.xml")).findall(".//s:sheet",ns)
    titles = [s.attrib["name"] for s in sheets]
    assert len(set(titles)) == len(titles) == 24 and max(map(len,titles)) <= 31
    assert titles[16:23] == ["Imported history summary","Imported activity calendar","Imported exercise breakdown","Imported resistance work","Imported comparable loads","Imported logged heights","Imported source coverage"]
    for name in z.namelist():
        assert not name.startswith("xl/externalLinks/")
        if name.endswith((".xml",".rels")):
            root = ET.fromstring(z.read(name))
            assert not root.findall(".//s:f",ns)
            assert b"2 sets of 10 at 50 lb" not in z.read(name)
    print("Imported workbook passed 24-sheet, XML, source privacy and formula checks")
