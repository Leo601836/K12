from __future__ import annotations

import hashlib
import json
import sys
import zipfile
from collections import Counter
from pathlib import Path

from pypdf import PdfReader


WORKSPACE_ROOT = Path(__file__).resolve().parent.parent
MANIFEST_DIRECTORY = WORKSPACE_ROOT / "data" / "foundation" / "manifests"
EXTRACTED_DIRECTORY = WORKSPACE_ROOT / "data" / "foundation" / "extracted"
DEFAULT_REPORT_PATH = WORKSPACE_ROOT / "reports" / "foundation" / "extraction-audit.json"


def sha256_bytes(value: bytes) -> str:
    return hashlib.sha256(value).hexdigest()


def normalized_path(value: Path) -> str:
    return value.relative_to(WORKSPACE_ROOT).as_posix()


def extract_pdf(record: dict, source_path: Path) -> None:
    # Some official archives contain recoverable duplicate page-box entries or
    # non-zero-indexed xref tables. Tolerant parsing still verifies the source
    # SHA-256 and lets us validate page count and extracted text.
    reader = PdfReader(str(source_path), strict=False)
    record["page_count"] = len(reader.pages)
    chunks: list[str] = []
    for page in reader.pages:
        text = page.extract_text() or ""
        chunks.append(text.strip())
    content = "\n\n".join(chunk for chunk in chunks if chunk).strip()
    if not content:
        record["extraction_status"] = "ocr_required"
        record["extracted_text_path"] = None
        record["extracted_text_sha256"] = None
        record["extracted_text_chars"] = 0
        return
    destination = EXTRACTED_DIRECTORY / record["track"] / str(record["year"]) / f"{record['id']}.txt"
    destination.parent.mkdir(parents=True, exist_ok=True)
    encoded = (content + "\n").encode("utf-8")
    destination.write_bytes(encoded)
    record["extraction_status"] = "text_extracted"
    record["extracted_text_path"] = normalized_path(destination)
    record["extracted_text_sha256"] = sha256_bytes(encoded)
    record["extracted_text_chars"] = len(content)


def inspect_zip(record: dict, source_path: Path) -> None:
    with zipfile.ZipFile(source_path) as archive:
        bad_member = archive.testzip()
        if bad_member is not None:
            raise ValueError(f"ZIP CRC 校验失败：{bad_member}")
        members = [
            {
                "name": item.filename,
                "bytes": item.file_size,
                "compressed_bytes": item.compress_size,
                "crc32": f"{item.CRC:08x}",
            }
            for item in archive.infolist()
            if not item.is_dir()
        ]
    destination = EXTRACTED_DIRECTORY / record["track"] / str(record["year"]) / f"{record['id']}.entries.json"
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(members, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    record["extraction_status"] = "archive_validated"
    record["archive_entry_count"] = len(members)
    record["archive_index_path"] = normalized_path(destination)
    record["extracted_text_path"] = None
    record["extracted_text_sha256"] = None
    record["extracted_text_chars"] = None


def process_record(record: dict) -> None:
    if record.get("collection_status") != "downloaded":
        return
    local_path = record.get("local_path")
    if not local_path:
        raise ValueError(f"{record.get('id')} 缺少 local_path")
    source_path = (WORKSPACE_ROOT / local_path).resolve()
    raw_root = (WORKSPACE_ROOT / "data" / "foundation" / "raw").resolve()
    if raw_root not in source_path.parents:
        raise ValueError(f"{record.get('id')} 文件超出 raw 目录")
    data = source_path.read_bytes()
    if not data:
        raise ValueError(f"{record.get('id')} 是零字节文件")
    digest = sha256_bytes(data)
    if digest != record.get("sha256"):
        raise ValueError(f"{record.get('id')} SHA-256 不一致")
    mime_type = record.get("mime_type")
    if mime_type == "application/pdf":
        extract_pdf(record, source_path)
    elif mime_type == "application/zip":
        inspect_zip(record, source_path)
    elif mime_type in {"image/png", "image/jpeg"}:
        record["extraction_status"] = "ocr_required"
    else:
        record["extraction_status"] = "unsupported"


def main() -> int:
    requested_track = next(
        (argument.split("=", 1)[1] for argument in sys.argv[1:] if argument.startswith("--track=")),
        None,
    )
    report_path = (
        WORKSPACE_ROOT / "reports" / "foundation" / f"extraction-audit.{requested_track}.json"
        if requested_track
        else DEFAULT_REPORT_PATH
    )
    errors: list[str] = []
    records_total = 0
    downloaded_total = 0
    statuses: Counter[str] = Counter()
    for manifest_path in sorted(MANIFEST_DIRECTORY.glob("*.jsonl")):
        if requested_track and not manifest_path.name.startswith(f"{requested_track}."):
            continue
        records: list[dict] = []
        for line_number, source in enumerate(manifest_path.read_text(encoding="utf-8").splitlines(), start=1):
            if not source.strip():
                continue
            record = json.loads(source)
            records.append(record)
            records_total += 1
            if record.get("collection_status") == "downloaded":
                downloaded_total += 1
                try:
                    process_record(record)
                except Exception as error:  # retain the precise record and continue auditing
                    record["extraction_status"] = "failed"
                    errors.append(f"{manifest_path.name}:{line_number} {record.get('id')}: {error}")
                statuses[record.get("extraction_status", "not_attempted")] += 1
        manifest_path.write_text(
            "\n".join(json.dumps(record, ensure_ascii=False, separators=(",", ":")) for record in records) + "\n",
            encoding="utf-8",
        )
    report = {
        "generated_at": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),
        "records": records_total,
        "downloaded_records": downloaded_total,
        "extraction_statuses": dict(sorted(statuses.items())),
        "errors": errors,
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
