import os
import fitz
from pdf2image import convert_from_path
import easyocr

# IMPORTANT: explicitly set poppler path
POPPLER_PATH = r"C:\Release-25.12.0-0\poppler-25.12.0\Library\bin"

# Initialize OCR once
_reader = easyocr.Reader(['en'], gpu=True)

# -----------------------------
# IMAGE OCR
# -----------------------------
def extract_text_from_image(image_path: str) -> str:
    results = _reader.readtext(image_path, detail=0, paragraph=True)
    return "\n".join(results)


# -----------------------------
# PDF OCR (FORCED OCR)
# -----------------------------
def extract_text_from_pdf(pdf_path: str):
    """
    Hybrid PDF extractor:
    1. Try native text extraction (fast, accurate)
    2. Fall back to OCR if text is empty
    """

    pages = []

    # ---------- 1️⃣ Try native text ----------
    try:
        doc = fitz.open(pdf_path)
        for i, page in enumerate(doc):
            text = page.get_text().strip()
            if text:
                pages.append({
                    "page": i + 1,
                    "text": text
                })
        doc.close()
    except Exception as e:
        print("PyMuPDF text extraction failed:", e)

    # If we got text, return immediately
    if pages:
        return pages

    print("No native text found — falling back to OCR")

    # ---------- 2️⃣ OCR fallback ----------
    try:
        images = convert_from_path(
            pdf_path,
            dpi=300,
            poppler_path=POPPLER_PATH
        )
    except Exception as e:
        print("PDF → image conversion failed:", e)
        return []

    for i, img in enumerate(images):
        text = "\n".join(
            _reader.readtext(img, detail=0, paragraph=True)
        )
        pages.append({
            "page": i + 1,
            "text": text
        })

    return pages