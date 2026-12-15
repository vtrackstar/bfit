"""Bounded text-layer extraction for PDF workout imports.

No OCR, image extraction, JavaScript, attachments, form execution or external
resource loading. Every extracted text block retains its original page number.
"""
from __future__ import annotations

import io
from pypdf import PdfReader

MAX_FILE_BYTES = 15_000_000
MAX_PAGES = 500
MAX_PAGE_CHARS = 100_000
MAX_TOTAL_CHARS = 2_000_000


class PdfImportError(ValueError):
    pass


def extract_pdf(source):
    if hasattr(source, "read"):
        raw = source.read(MAX_FILE_BYTES + 1)
    else:
        raw = bytes(source)
    if len(raw) > MAX_FILE_BYTES:
        raise PdfImportError("PDF exceeds compressed-size limit")
    if not raw.startswith(b"%PDF-"):
        raise PdfImportError("file is not a PDF")
    try:
        reader = PdfReader(io.BytesIO(raw), strict=True)
    except Exception as exc:
        raise PdfImportError("PDF structure is invalid or unsupported") from exc
    if reader.is_encrypted:
        raise PdfImportError("password-protected PDFs are not supported")
    try:
        count = len(reader.pages)
    except Exception as exc:
        raise PdfImportError("PDF page tree is invalid") from exc
    if count < 1 or count > MAX_PAGES:
        raise PdfImportError("PDF page count outside supported bounds")

    pages = []
    total = 0
    for index, page in enumerate(reader.pages):
        try:
            text = page.extract_text(extraction_mode="plain") or ""
        except Exception as exc:
            raise PdfImportError(f"page {index + 1} text extraction failed") from exc
        if not isinstance(text, str) or len(text) > MAX_PAGE_CHARS:
            raise PdfImportError(f"page {index + 1} text exceeds supported bounds")
        total += len(text)
        if total > MAX_TOTAL_CHARS:
            raise PdfImportError("PDF extracted text exceeds total limit")
        # Preserve the original text and provide a convenience line view.
        # Lines are not treated as exercises or session boundaries.
        lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        pages.append({
            "page": index + 1,
            "text": text,
            "lines": [{"line": i + 1, "text": line} for i, line in enumerate(lines)],
            "has_text": bool(text.strip()),
            "review_required": True,
        })
    return {
        "kind": "pdf",
        "authority": "none",
        "review_required": True,
        "metadata": {
            "page_count": count,
            "extracted_characters": total,
            "text_layer_only": True,
            "ocr_used": False,
            "javascript_executed": False,
            "attachments_extracted": False,
        },
        "pages": pages,
    }
