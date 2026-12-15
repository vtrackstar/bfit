"""Bounded, read-only XLSX content extraction for BFit's review-first import flow.

This module reads OOXML package parts only. It never evaluates formulas, macros,
external links, embedded objects, or workbook scripts. All returned values retain
sheet/cell coordinates and formula metadata for explicit review.
"""
from __future__ import annotations

import posixpath
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import PurePosixPath

MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL_DOC = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships"
NS = {"m": MAIN, "r": REL_DOC, "p": PKG_REL}
CELL_RE = re.compile(r"^([A-Z]{1,3})([1-9][0-9]{0,6})$")
MAX_ARCHIVE = 32 * 1024 * 1024
MAX_EXPANDED = 128 * 1024 * 1024
MAX_PARTS = 5000
MAX_SHEETS = 200
MAX_CELLS = 400_000
MAX_SHARED_STRINGS = 500_000
MAX_TEXT = 8192


class XlsxImportError(ValueError):
    pass


def _text(node):
    return "".join(node.itertext()) if node is not None else ""


def _xml(zf, name):
    try:
        info = zf.getinfo(name)
    except KeyError as exc:
        raise XlsxImportError(f"missing OOXML part: {name}") from exc
    if info.file_size > MAX_EXPANDED:
        raise XlsxImportError("OOXML part exceeds expanded-size limit")
    try:
        return ET.fromstring(zf.read(name))
    except (ET.ParseError, RuntimeError, zipfile.BadZipFile) as exc:
        raise XlsxImportError(f"invalid XML part: {name}") from exc


def _resolve_part(base_part, target):
    if not target or target.startswith("/") or "\\" in target:
        raise XlsxImportError("unsafe relationship target")
    resolved = posixpath.normpath(posixpath.join(posixpath.dirname(base_part), target))
    if resolved.startswith("../") or resolved == "..":
        raise XlsxImportError("relationship escapes package")
    return resolved


def _column_number(letters):
    value = 0
    for char in letters:
        value = value * 26 + ord(char) - 64
    return value


def _hidden_ranges(values, attr, maximum):
    indexes = []
    for item in values:
        if item.get("hidden") in ("1", "true", "True"):
            try:
                start = int(item.get(attr[0], "0"))
                end = int(item.get(attr[1], str(start)))
            except ValueError as exc:
                raise XlsxImportError("invalid hidden row/column range") from exc
            if start < 1 or end < start or end > maximum:
                raise XlsxImportError("hidden row/column range outside bounds")
            indexes.append((start, end))
    indexes.sort()
    merged = []
    for start, end in indexes:
        if merged and start <= merged[-1][1] + 1:
            merged[-1] = (merged[-1][0], max(merged[-1][1], end))
        else:
            merged.append((start, end))
    return [list(pair) for pair in merged]


def extract_xlsx(source):
    """Return a bounded inventory with literal/cached values and exact coordinates."""
    try:
        zf = zipfile.ZipFile(source)
    except (OSError, zipfile.BadZipFile) as exc:
        raise XlsxImportError("not a readable XLSX/OOXML archive") from exc
    with zf:
        infos = zf.infolist()
        if len(infos) > MAX_PARTS or sum(i.file_size for i in infos) > MAX_EXPANDED:
            raise XlsxImportError("workbook archive bounds exceeded")
        if sum(i.compress_size for i in infos) > MAX_ARCHIVE:
            raise XlsxImportError("compressed workbook exceeds size limit")
        names = {i.filename for i in infos}
        if len(names) != len(infos) or any(n.startswith("/") or ".." in PurePosixPath(n).parts for n in names):
            raise XlsxImportError("unsafe or duplicate OOXML package paths")

        external_parts = sum(
            1 for name in names
            if name.startswith(("xl/externalLinks/", "xl/embeddings/", "xl/activeX/"))
            or name.endswith("vbaProject.bin")
            or name == "xl/connections.xml"
        ) + external_relationships

        workbook = _xml(zf, "xl/workbook.xml")
        rels_root = _xml(zf, "xl/_rels/workbook.xml.rels")
        relationships = {}
        external_relationships = 0
        for rel_name in names:
            if rel_name.endswith(".rels"):
                rel_root = _xml(zf, rel_name)
                external_relationships += sum(
                    1 for rel in rel_root.findall("p:Relationship", NS)
                    if rel.get("TargetMode") == "External"
                )
        for rel in rels_root.findall("p:Relationship", NS):
            if rel.get("TargetMode") == "External":
                continue
            relationships[rel.get("Id")] = _resolve_part("xl/workbook.xml", rel.get("Target"))

        shared = []
        if "xl/sharedStrings.xml" in names:
            root = _xml(zf, "xl/sharedStrings.xml")
            for item in root.findall("m:si", NS):
                shared.append(_text(item))
                if len(shared) > MAX_SHARED_STRINGS:
                    raise XlsxImportError("shared-string count limit exceeded")

        sheets_node = workbook.find("m:sheets", NS)
        sheet_nodes = [] if sheets_node is None else sheets_node.findall("m:sheet", NS)
        if not sheet_nodes or len(sheet_nodes) > MAX_SHEETS:
            raise XlsxImportError("workbook sheet count outside supported bounds")

        sheets = []
        total_cells = 0
        for sheet_index, sheet in enumerate(sheet_nodes):
            rel_id = sheet.get(f"{{{REL_DOC}}}id")
            part = relationships.get(rel_id)
            if not part or part not in names:
                raise XlsxImportError("worksheet relationship is missing or invalid")
            root = _xml(zf, part)
            state = sheet.get("state", "visible")
            row_nodes = root.findall(".//m:sheetData/m:row", NS)
            col_nodes = root.findall(".//m:cols/m:col", NS)
            hidden_rows = _hidden_ranges(row_nodes, ("r", "r"), 1_048_576)
            hidden_cols = _hidden_ranges(col_nodes, ("min", "max"), 16_384)
            cells = []
            seen = set()
            for cell in root.findall(".//m:sheetData/m:row/m:c", NS):
                address = cell.get("r", "")
                match = CELL_RE.fullmatch(address)
                if not match:
                    raise XlsxImportError("invalid cell coordinate")
                row_num = int(match.group(2))
                col_num = _column_number(match.group(1))
                if row_num > 1_048_576 or col_num > 16_384 or address in seen:
                    raise XlsxImportError("duplicate or out-of-range cell coordinate")
                seen.add(address)
                total_cells += 1
                if total_cells > MAX_CELLS:
                    raise XlsxImportError("workbook cell limit exceeded")
                kind = "formula" if cell.find("m:f", NS) is not None else "literal"
                formula = _text(cell.find("m:f", NS)) if kind == "formula" else None
                cell_type = cell.get("t", "n")
                value_node = cell.find("m:v", NS)
                inline_node = cell.find("m:is", NS)
                raw = _text(inline_node) if cell_type == "inlineStr" else _text(value_node)
                if cell_type == "s" and raw != "":
                    try:
                        raw = shared[int(raw)]
                    except (ValueError, IndexError) as exc:
                        raise XlsxImportError("invalid shared-string index") from exc
                if cell_type == "b" and raw in ("0", "1"):
                    raw = "FALSE" if raw == "0" else "TRUE"
                if cell_type == "e":
                    kind = "error"
                if len(raw) > MAX_TEXT or (formula is not None and len(formula) > MAX_TEXT):
                    raise XlsxImportError("cell text exceeds limit")
                cells.append({
                    "address": address,
                    "kind": kind,
                    "type": cell_type,
                    "value": raw,
                    "formula": formula,
                })
            merges_node = root.find("m:mergeCells", NS)
            merges = [] if merges_node is None else [x.get("ref") for x in merges_node.findall("m:mergeCell", NS)]
            if len(merges) > 5000:
                raise XlsxImportError("merged-cell count limit exceeded")
            sheets.append({
                "name": sheet.get("name", f"Sheet {sheet_index + 1}"),
                "state": state,
                "visibility": {
                    "complete": True,
                    "rows": hidden_rows,
                    "columns": hidden_cols,
                },
                "cells": cells,
                "merges": merges,
            })
        return {
            "kind": "xlsx",
            "authority": "none",
            "external_parts": external_parts,
            "sheets": sheets,
            "metadata": {
                "formula_policy": "cached-values-only; formulas-not-executed",
                "macros_executed": False,
                "external_links_followed": False,
                "cell_count": total_cells,
            },
        }


if __name__ == "__main__":
    import argparse
    import json
    parser = argparse.ArgumentParser()
    parser.add_argument("file")
    args = parser.parse_args()
    print(json.dumps(extract_xlsx(args.file), ensure_ascii=False, indent=2))
