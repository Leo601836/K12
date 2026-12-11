from __future__ import annotations

import hashlib
import json
from pathlib import Path

from PIL import Image
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[2]
RAW_ROOT = ROOT / "data" / "foundation" / "raw" / "gaokao" / "national"
EXTRACTED_ROOT = ROOT / "data" / "foundation" / "extracted" / "gaokao"
REPORT_PATH = ROOT / "reports" / "foundation" / "gaokao-national-2012-2016-validation.json"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def validate_pdf(path: Path, year: int) -> dict:
    reader = PdfReader(path, strict=False)
    if not reader.pages:
        raise ValueError(f"PDF has no pages: {path}")
    page_texts = []
    for index, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""
        page_texts.append(text.strip())
        if len(text.strip()) < 40:
            raise ValueError(f"PDF page {index} has too little extractable text: {path}")

    subject = path.stem
    extracted_path = EXTRACTED_ROOT / str(year) / f"gaokao-cn-{year}-official_analysis-{subject}.txt"
    extracted_path.parent.mkdir(parents=True, exist_ok=True)
    content = "\n\n".join(
        f"--- page {index} ---\n{text}" for index, text in enumerate(page_texts, start=1)
    ) + "\n"
    # Keep the on-disk bytes identical on Windows and Unix. Path.write_text()
    # applies platform newline translation, which made the recorded LF-only
    # SHA-256 differ from the CRLF file written on Windows.
    extracted_path.write_bytes(content.encode("utf-8"))
    return {
        "local_path": path.relative_to(ROOT).as_posix(),
        "mime_type": "application/pdf",
        "byte_size": path.stat().st_size,
        "sha256": sha256(path),
        "page_count": len(reader.pages),
        "page_text_chars": [len(text) for text in page_texts],
        "extracted_text_path": extracted_path.relative_to(ROOT).as_posix(),
        "extracted_text_chars": len(content),
        "extracted_text_sha256": hashlib.sha256(content.encode("utf-8")).hexdigest(),
        "validation_status": "signature_pages_text_and_sha_verified",
    }


def validate_jpeg(path: Path) -> dict:
    with Image.open(path) as image:
        image.load()
        if image.format != "JPEG":
            raise ValueError(f"Unexpected image format {image.format}: {path}")
        width, height = image.size
    if width < 600 or height < 800:
        raise ValueError(f"Image resolution too small ({width}x{height}): {path}")
    return {
        "local_path": path.relative_to(ROOT).as_posix(),
        "mime_type": "image/jpeg",
        "byte_size": path.stat().st_size,
        "sha256": sha256(path),
        "width": width,
        "height": height,
        "validation_status": "jpeg_decode_dimensions_and_sha_verified",
    }


def main() -> None:
    records = []
    for year in (2014, 2015, 2016):
        directory = RAW_ROOT / str(year) / "official_analysis"
        for path in sorted(directory.glob("*.pdf")):
            records.append(validate_pdf(path, year))
    for year in (2015, 2016):
        directory = RAW_ROOT / str(year) / "annual_syllabus"
        for path in sorted(directory.rglob("*.jpg")):
            records.append(validate_jpeg(path))

    if len(records) != 30:
        raise ValueError(f"Expected 30 history assets, found {len(records)}")
    report = {
        "scope": "全国高考2012-2016扩期中的可取得官方实体",
        "validated_files": len(records),
        "pdf_files": sum(record["mime_type"] == "application/pdf" for record in records),
        "jpeg_files": sum(record["mime_type"] == "image/jpeg" for record in records),
        "total_bytes": sum(record["byte_size"] for record in records),
        "errors": [],
        "records": records,
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({key: report[key] for key in ("validated_files", "pdf_files", "jpeg_files", "total_bytes", "errors")}, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
