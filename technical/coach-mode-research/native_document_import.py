"""Bounded plain Word table adapter for fictional local import; not a public upload parser."""
import sys, json, hashlib
from layout_inventory import open_package, xml, W, Hold
P='{http://schemas.openxmlformats.org/package/2006/relationships}'
def extract(data):
    if not 0<len(data)<=2_000_000: raise Hold('input bound')
    with open_package(data) as z:
        for name in z.namelist():
            if any(x in name.lower() for x in ('vbaproject','embeddings/','activex/','customxml/','comments','footnotes','endnotes','header','footer')): raise Hold('unsupported document part')
            if name.endswith('.rels'):
                root=xml(z,name)
                if root.tag!=P+'Relationships' or any(x.tag!=P+'Relationship' or x.get('TargetMode','Internal')!='Internal' for x in root): raise Hold('external relationship')
        for name in ('word/styles.xml','word/stylesWithEffects.xml','word/settings.xml'):
            if name in z.namelist() and any(e.tag in (W+'vanish',W+'webHidden',W+'specVanish') for e in xml(z,name).iter()): raise Hold('hidden text configuration')
        root=xml(z,'word/document.xml')
        # Strict text-only structural whitelist. Do not flatten tracked edits, links, hidden text,
        # fields, drawings, embedded content, styles or merged cells into an executable prescription.
        if root.tag!=W+'document': raise Hold('root')
        body=root.find(W+'body')
        if body is None or len(root)!=1: raise Hold('body')
        tables=[c for c in body if c.tag==W+'tbl']
        if len(tables)!=1 or any(c.tag not in (W+'tbl',W+'sectPr',W+'p') for c in body): raise Hold('single table')
        def paragraph(p):
            out=[]
            for r in p:
                if r.tag!=W+'r': raise Hold('unsupported paragraph')
                for child in r:
                    if child.tag==W+'t' and not len(child):
                        v=child.text or ''
                        if any(ord(c)<32 for c in v) or '_x' in v: raise Hold('ambiguous text')
                        out.append(v)
                    elif child.tag==W+'br' and not child.attrib and not len(child): out.append('\n')
                    else: raise Hold('unsupported run')
            return ''.join(out)
        for c in body:
            if c.tag==W+'p' and paragraph(c).strip(): raise Hold('outside table text')
            if c.tag==W+'sectPr' and any(x.tag not in (W+'pgSz',W+'pgMar',W+'cols',W+'docGrid') for x in c): raise Hold('section')
        table=tables[0]
        if any(c.tag not in (W+'tr',W+'tblPr',W+'tblGrid') for c in table): raise Hold('table')
        # Permit only inert geometry properties; reject style-based inherited text.
        props={W+'tblPr':{W+'tblW',W+'tblBorders',W+'tblLayout',W+'tblCellMar',W+'tblLook'},W+'tblGrid':{W+'gridCol'},W+'tcPr':{W+'tcW'}}
        def geometry(c):
            if any(x.tag not in props[c.tag] for x in c): raise Hold('unsupported geometry')
        for c in table:
            if c.tag in props: geometry(c)
        rows=table.findall(W+'tr')
        if len(rows)!=2: raise Hold('two rows required')
        cells=[]
        for row in rows:
            if len(row)!=2 or any(c.tag!=W+'tc' for c in row): raise Hold('two cells required')
            for c in row:
                if any(x.tag not in (W+'p',W+'tcPr') for x in c): raise Hold('unsupported cell')
                for x in c.findall(W+'tcPr'): geometry(x)
                text='\n'.join(paragraph(x) for x in c.findall(W+'p'))
                if len(text)>8000: raise Hold('cell bound')
                cells.append(text)
        if cells[0]!='D' or cells[2].strip() or not cells[3].strip(): raise Hold('layout')
        return {'sourceFingerprint':hashlib.sha256(data).hexdigest(),'cells':cells}
if __name__=='__main__':
    try:
        print(json.dumps(extract(sys.stdin.buffer.read(2_000_001)),ensure_ascii=True,separators=(',',':')))
    except Exception:
        sys.stderr.write('Word file held: unsupported or invalid source.\n')
        sys.exit(1)
