import io
import unittest
from reportlab.pdfgen import canvas
from pypdf import PdfWriter
from source_inventory_pdf import extract_pdf, PdfImportError


def make_pdf():
    stream = io.BytesIO()
    pdf = canvas.Canvas(stream)
    pdf.drawString(72, 720, "Monday AM")
    pdf.drawString(72, 700, "Back squat: 3 sets of 5 reps")
    pdf.showPage()
    pdf.drawString(72, 720, "Tuesday PM")
    pdf.drawString(72, 700, "Tempo run: 6 x 200m")
    pdf.save()
    return stream.getvalue()


class PdfTextInventoryTests(unittest.TestCase):
    def test_extracts_text_by_page_without_inventing_workout_rows(self):
        result = extract_pdf(make_pdf())
        self.assertEqual(result["kind"], "pdf")
        self.assertEqual(result["authority"], "none")
        self.assertEqual(result["metadata"]["page_count"], 2)
        self.assertTrue(result["metadata"]["text_layer_only"])
        self.assertFalse(result["metadata"]["ocr_used"])
        self.assertIn("Back squat: 3 sets of 5 reps", result["pages"][0]["text"])
        self.assertIn("Tempo run: 6 x 200m", result["pages"][1]["text"])
        self.assertEqual(result["pages"][1]["page"], 2)
        self.assertTrue(result["pages"][0]["review_required"])

    def test_rejects_non_pdf_and_size_overflow(self):
        with self.assertRaises(PdfImportError):
            extract_pdf(b"not a PDF")
        with self.assertRaises(PdfImportError):
            extract_pdf(b"%PDF-" + b"x" * 15_000_001)

    def test_preserves_blank_pages(self):
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        stream = io.BytesIO()
        writer.write(stream)
        result = extract_pdf(stream.getvalue())
        self.assertEqual(len(result["pages"]), 1)
        self.assertFalse(result["pages"][0]["has_text"])

    def test_rejects_password_protected_pdf(self):
        writer = PdfWriter()
        writer.add_blank_page(width=612, height=792)
        writer.encrypt("private")
        stream = io.BytesIO()
        writer.write(stream)
        with self.assertRaises(PdfImportError):
            extract_pdf(stream.getvalue())


if __name__ == "__main__":
    unittest.main()
