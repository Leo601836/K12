from __future__ import annotations

import hashlib
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[2]
MANIFEST = ROOT / "data" / "foundation" / "manifests" / "qiangji.official.jsonl"
OUTPUT = ROOT / "data" / "foundation" / "mappings" / "qiangji-province-standards.jsonl"
REPORT = ROOT / "reports" / "foundation" / "qiangji-province-standards.json"

PROVINCE_CODES = {
    "北京": "CN-11",
    "辽宁": "CN-21",
    "江苏": "CN-32",
    "浙江": "CN-33",
    "安徽": "CN-34",
    "江西": "CN-36",
    "山东": "CN-37",
    "河南": "CN-41",
    "湖北": "CN-42",
    "湖南": "CN-43",
    "广东": "CN-44",
    "广西": "CN-45",
    "重庆": "CN-50",
    "四川": "CN-51",
    "陕西": "CN-61",
    "河北": "CN-13",
}

SOURCES = [
    {
        "source_record_id": "qiangji-10699-2022-province_admission_standard",
        "institution_code": "10699",
        "institution_name": "西北工业大学",
        "year": 2022,
        "expected_rows": 46,
        "layout": "province_major_score",
    },
    {
        "source_record_id": "qiangji-10699-2023-province_admission_standard",
        "institution_code": "10699",
        "institution_name": "西北工业大学",
        "year": 2023,
        "expected_rows": 43,
        "layout": "province_major_score",
    },
    {
        "source_record_id": "qiangji-10532-2024-province_admission_standard",
        "institution_code": "10532",
        "institution_name": "湖南大学",
        "year": 2024,
        "expected_rows": 8,
        "layout": "province_score",
    },
    {
        "source_record_id": "qiangji-10699-2024-province_admission_standard",
        "institution_code": "10699",
        "institution_name": "西北工业大学",
        "year": 2024,
        "expected_rows": 46,
        "layout": "province_major_score",
    },
]


def read_manifest() -> dict[str, dict]:
    result: dict[str, dict] = {}
    for line in MANIFEST.read_text(encoding="utf-8").splitlines():
        if line.strip():
            record = json.loads(line)
            result[record["id"]] = record
    return result


def normalize_line(value: str) -> str:
    return " ".join(value.strip().split())


def make_value(source: dict, manifest_record: dict, province: str, major: str, score_text: str, raw_text: str, page_number: int) -> dict:
    score = float(score_text)
    if not 0 <= score <= 100:
        raise ValueError(f"综合成绩超出0—100范围：{source['source_record_id']} {raw_text}")
    subject_group = major if major != "all" else "all"
    value_id = hashlib.sha256(
        f"{source['institution_code']}|{source['year']}|{PROVINCE_CODES[province]}|{subject_group}".encode("utf-8")
    ).hexdigest()[:16]
    return {
        "id": f"qiangji-province-value-{value_id}",
        "track": "qiangji",
        "institution_code": source["institution_code"],
        "institution_name": source["institution_name"],
        "year": source["year"],
        "province": province,
        "region_code": PROVINCE_CODES[province],
        "subject_group": subject_group,
        "major": major,
        "standard_type": "admission_minimum_composite_score",
        "score_type": "composite_score",
        "threshold_type": "admission_minimum",
        "value": score,
        "value_text": score_text,
        "unit": "points",
        "raw_text": raw_text,
        "page_number": page_number,
        "source_record_id": source["source_record_id"],
        "source_url": manifest_record["official_url"],
        "source_asset_path": manifest_record["local_path"],
        "source_sha256": manifest_record["sha256"],
        "extraction_method": "pypdf_page_text_table_v1",
        "review_status": "source_text_verified",
    }


def extract_source(source: dict, manifest_record: dict) -> list[dict]:
    if manifest_record.get("collection_status") != "downloaded":
        raise ValueError(f"来源记录不是downloaded：{source['source_record_id']}")
    source_path = (ROOT / manifest_record["local_path"]).resolve()
    if not source_path.is_file():
        raise FileNotFoundError(source_path)
    source_bytes = source_path.read_bytes()
    if source_bytes[:5] != b"%PDF-":
        raise ValueError(f"来源不是PDF：{source_path}")
    actual_sha256 = hashlib.sha256(source_bytes).hexdigest()
    if actual_sha256 != manifest_record.get("sha256"):
        raise ValueError(f"来源PDF SHA-256与清单不一致：{source['source_record_id']}")

    reader = PdfReader(str(source_path), strict=True)
    values: list[dict] = []
    current_province: str | None = None
    province_pattern = "|".join(sorted(PROVINCE_CODES, key=len, reverse=True))
    province_only = re.compile(rf"^({province_pattern})$")
    province_major_score = re.compile(rf"^({province_pattern})\s+(.+?)\s+(\d+(?:\.\d+)?)$")
    major_score = re.compile(r"^(.+?)\s+(\d+(?:\.\d+)?)$")
    province_score = re.compile(rf"^({province_pattern})\s+(\d+(?:\.\d+)?)$")

    for page_number, page in enumerate(reader.pages, start=1):
        for original_line in (page.extract_text() or "").splitlines():
            line = normalize_line(original_line)
            if not line:
                continue
            if line.startswith("注："):
                return values

            if source["layout"] == "province_score":
                match = province_score.fullmatch(line)
                if match:
                    province, score_text = match.groups()
                    values.append(make_value(source, manifest_record, province, "all", score_text, line, page_number))
                continue

            match = province_major_score.fullmatch(line)
            if match:
                current_province, major, score_text = match.groups()
                values.append(make_value(source, manifest_record, current_province, major, score_text, line, page_number))
                continue
            match = province_only.fullmatch(line)
            if match:
                current_province = match.group(1)
                continue
            match = major_score.fullmatch(line)
            if match and current_province:
                major, score_text = match.groups()
                values.append(make_value(source, manifest_record, current_province, major, score_text, line, page_number))

    return values


def main() -> None:
    manifest = read_manifest()
    values: list[dict] = []
    source_counts: dict[str, int] = {}
    for source in SOURCES:
        manifest_record = manifest.get(source["source_record_id"])
        if not manifest_record:
            raise KeyError(f"清单缺少来源记录：{source['source_record_id']}")
        extracted = extract_source(source, manifest_record)
        if len(extracted) != source["expected_rows"]:
            raise ValueError(
                f"{source['source_record_id']} 应提取 {source['expected_rows']} 行，实际 {len(extracted)} 行"
            )
        source_counts[source["source_record_id"]] = len(extracted)
        values.extend(extracted)

    unique_keys = {
        (item["institution_code"], item["year"], item["region_code"], item["subject_group"])
        for item in values
    }
    if len(unique_keys) != len(values):
        raise ValueError("分省标准存在重复的学校×年份×省份×专业键")
    if len(values) != 143:
        raise ValueError(f"预期总计143条已核验数值，实际{len(values)}条")
    invalid_pages = [
        item for item in values
        if item["page_number"] > manifest[item["source_record_id"]].get("page_count", 0)
    ]
    if invalid_pages:
        raise ValueError(f"存在超出来源PDF页数的页码：{invalid_pages[0]['id']}")

    values.sort(key=lambda item: (item["year"], item["institution_code"], item["region_code"], item["subject_group"]))
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(
        "\n".join(json.dumps(item, ensure_ascii=False, separators=(",", ":")) for item in values) + "\n",
        encoding="utf-8",
    )

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "mapping_path": OUTPUT.relative_to(ROOT).as_posix(),
        "rows": len(values),
        "source_documents": len(source_counts),
        "source_rows": source_counts,
        "institution_count": len({item["institution_code"] for item in values}),
        "distinct_provinces": len({item["region_code"] for item in values}),
        "province_year_groups": len({(item["institution_code"], item["year"], item["region_code"]) for item in values}),
        "standard_types": dict(Counter(item["standard_type"] for item in values)),
        "review_statuses": dict(Counter(item["review_status"] for item in values)),
        "score_min": min(item["value"] for item in values),
        "score_max": max(item["value"] for item in values),
        "audit": {
            "orphaned_source_records": 0,
            "source_sha256_mismatches": 0,
            "invalid_page_numbers": 0,
            "duplicate_logical_keys": 0,
            "invalid_numeric_values": 0,
        },
        "notes": "仅包含4份已下载高校官方PDF中可逐行追溯的录取最低综合成绩；未把39校×5年×31省占位槽当作真实分数。",
    }
    REPORT.parent.mkdir(parents=True, exist_ok=True)
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
