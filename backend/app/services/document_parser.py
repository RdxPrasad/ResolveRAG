import io
import os
from pathlib import Path
from typing import Tuple

from docx import Document
from pypdf import PdfReader

MAX_UPLOAD_BYTES = int(os.getenv("MAX_POLICY_UPLOAD_BYTES", str(10 * 1024 * 1024)))
MIN_EXTRACTED_CHARS = 50

ALLOWED_EXTENSIONS = {".pdf", ".docx"}
ALLOWED_MIME_TYPES = {
    ".pdf": {"application/pdf", "application/x-pdf"},
    ".docx": {
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/octet-stream",
    },
}


class DocumentExtractionError(ValueError):
    """Raised when an uploaded document fails validation or text extraction."""


def sanitize_title_from_filename(filename: str) -> str:
    """Derive a clean, safe document title from an untrusted filename."""
    stem = Path(filename or "Uploaded Policy").stem
    cleaned = " ".join(stem.replace("_", " ").replace("-", " ").split()).strip()
    return (cleaned or "Uploaded Policy")[:255]


def validate_and_extract_text(
    filename: str,
    content_type: str | None,
    file_bytes: bytes,
) -> Tuple[str, str]:
    """
    Validate file extension, MIME type, magic bytes, and size, then extract text.

    Returns (extracted_text, detected_extension).
    Raises DocumentExtractionError on invalid, empty, encrypted, or corrupted files.
    """
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise DocumentExtractionError(
            "Unsupported file format. Only PDF (.pdf) and Word (.docx) files are allowed."
        )

    if not file_bytes:
        raise DocumentExtractionError("The uploaded file is empty.")

    if len(file_bytes) > MAX_UPLOAD_BYTES:
        max_mb = MAX_UPLOAD_BYTES // (1024 * 1024)
        raise DocumentExtractionError(
            f"File exceeds the maximum allowed size of {max_mb} MB."
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES[ext]:
        raise DocumentExtractionError(
            f"Invalid MIME type '{content_type}' for {ext.upper()} file."
        )

    # Verify magic bytes so validation does not rely solely on MIME type or extension
    if ext == ".pdf" and not file_bytes.lstrip().startswith(b"%PDF-"):
        raise DocumentExtractionError("The uploaded file is not a valid PDF document.")
    if ext == ".docx" and not file_bytes.startswith(b"PK\x03\x04"):
        raise DocumentExtractionError("The uploaded file is not a valid DOCX document.")

    if ext == ".pdf":
        text = _extract_pdf_text(file_bytes)
    else:
        text = _extract_docx_text(file_bytes)

    if len(text.strip()) < MIN_EXTRACTED_CHARS:
        raise DocumentExtractionError(
            f"Document must contain at least {MIN_EXTRACTED_CHARS} characters of extractable text."
        )

    return text.strip(), ext


def _extract_pdf_text(file_bytes: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(file_bytes))
        if reader.is_encrypted:
            raise DocumentExtractionError(
                "Encrypted or password-protected PDF files are not supported."
            )
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages).strip()
    except DocumentExtractionError:
        raise
    except Exception as exc:
        raise DocumentExtractionError("Unable to read PDF file. It may be corrupted.") from exc


def _extract_docx_text(file_bytes: bytes) -> str:
    try:
        doc = Document(io.BytesIO(file_bytes))
        parts = [p.text.strip() for p in doc.paragraphs if p.text and p.text.strip()]
        for table in doc.tables:
            for row in table.rows:
                row_text = " | ".join(
                    cell.text.strip() for cell in row.cells if cell.text and cell.text.strip()
                )
                if row_text:
                    parts.append(row_text)
        return "\n".join(parts).strip()
    except Exception as exc:
        raise DocumentExtractionError("Unable to read DOCX file. It may be corrupted.") from exc
