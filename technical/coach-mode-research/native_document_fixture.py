"""Minimal fictional text-only Word table using standard library OOXML."""
import sys, io, zipfile
from xml.sax.saxutils import escape
def fixture(kind):
    w='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
    p='http://schemas.openxmlformats.org/package/2006/relationships'
    r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    def cell(lines):
        return '<w:tc>'+''.join('<w:p><w:r><w:t>'+escape(x)+'</w:t></w:r></w:p>' for x in lines)+'</w:tc>'
    day='Monday' if kind=='wrong-day' else 'Tuesday'
    c=cell(['Push-up 2x5','Squat 3x8','Complex circuit'])
    if kind=='hidden': c=c.replace('<w:r>','<w:r><w:rPr><w:vanish/></w:rPr>',1)
    body='<w:tbl><w:tr>'+cell(['D'])+cell([day])+'</w:tr><w:tr>'+cell([''])+c+'</w:tr></w:tbl>'
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
        z.writestr('word/document.xml',f'<w:document xmlns:w="{w}"><w:body>{body}</w:body></w:document>')
        z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
        z.writestr('_rels/.rels',f'<Relationships xmlns="{p}"><Relationship Id="rId1" Type="{r}/officeDocument" Target="word/document.xml"/></Relationships>')
    return out.getvalue()
if __name__=='__main__':sys.stdout.buffer.write(fixture(sys.argv[1] if len(sys.argv)>1 else 'valid'))
