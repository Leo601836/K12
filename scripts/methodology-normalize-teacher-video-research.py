#!/usr/bin/env python3
"""Normalize parallel public-video research into the append-only inventory contract."""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any


def load_collector_module() -> Any:
    collector_path = Path(__file__).with_name(
        "methodology-collect-bilibili-teacher-videos.py"
    )
    spec = importlib.util.spec_from_file_location(
        "methodology_teacher_video_collector", collector_path
    )
    if spec is None or spec.loader is None:
        raise RuntimeError(f"cannot load collector helpers: {collector_path}")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


COLLECTOR = load_collector_module()
BEIJING = timezone(timedelta(hours=8))
WINDOW_START = datetime.fromisoformat("2016-07-24T00:00:00+08:00").astimezone(
    timezone.utc
)
WINDOW_END = datetime.fromisoformat(
    "2026-07-24T23:59:59.999+08:00"
).astimezone(timezone.utc)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--scopes", required=True)
    parser.add_argument("--humanities", required=True)
    parser.add_argument("--humanities-summary", required=True)
    parser.add_argument("--stem", required=True)
    parser.add_argument("--stem-summary", required=True)
    parser.add_argument("--bio-geo", required=True)
    parser.add_argument("--bio-geo-summary", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--summary", required=True)
    return parser.parse_args()


def read_json_lines(path: Path) -> list[dict[str, Any]]:
    rows = []
    for line_no, line in enumerate(path.read_text(encoding="utf-8-sig").splitlines(), 1):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError as exc:
            raise ValueError(f"{path}:{line_no}: invalid JSON: {exc}") from exc
    return rows


def read_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8-sig"))


def stable_id(prefix: str, *values: Any) -> str:
    digest = hashlib.sha256(
        "\x00".join(str(value) for value in values).encode("utf-8")
    ).hexdigest()[:20]
    return f"{prefix}-{digest}"


def repair_mojibake(value: Any) -> Any:
    if not isinstance(value, str) or not value:
        return value
    original_han = len(re.findall(r"[\u3400-\u9fff]", value))
    candidates = [value]
    for encoding in ("latin1", "cp1252"):
        try:
            candidates.append(value.encode(encoding).decode("utf-8"))
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
    return max(
        candidates,
        key=lambda item: (
            len(re.findall(r"[\u3400-\u9fff]", item)),
            -item.count("�"),
            -len(item),
        ),
    ) if any(
        len(re.findall(r"[\u3400-\u9fff]", item)) > original_han
        for item in candidates
    ) else value


def parse_timestamp(value: Any) -> datetime | None:
    if value is None or value == "":
        return None
    normalized = str(value).strip().replace("Z", "+00:00")
    normalized = re.sub(
        r"(\.\d{6})\d+(?=[+-]\d{2}:\d{2}$)", r"\1", normalized
    )
    parsed = datetime.fromisoformat(normalized)
    if parsed.tzinfo is None:
        raise ValueError(f"timestamp lacks timezone: {value}")
    return parsed.astimezone(timezone.utc)


def iso_utc(value: datetime) -> str:
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def integer_metric(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return max(0, value)
    if isinstance(value, float) and value >= 0:
        return int(value)
    if not isinstance(value, str):
        return None
    normalized = value.strip().replace(",", "")
    match = re.search(r"(\d+(?:\.\d+)?)\s*([万亿]?)", normalized)
    if not match:
        return None
    multiplier = {"": 1, "万": 10_000, "亿": 100_000_000}[match.group(2)]
    return int(float(match.group(1)) * multiplier)


def source_row(row: dict[str, Any], source_group: str) -> dict[str, Any] | None:
    if source_group == "humanities":
        if row.get("acquisition_scope_decision") not in (None, "include"):
            return None
        return {
            "uid": str(row["creator_uid"]),
            "bvid": row["native_content_id"],
            "url": row["canonical_url"],
            "title": repair_mojibake(row.get("title", "")),
            "transient_text": repair_mojibake(row.get("description", "")),
            "published_at": row.get("published_at"),
            "duration_seconds": COLLECTOR.duration_seconds(row.get("duration")),
            "metrics": {
                "view_count": integer_metric(row.get("view_count")),
                "comment_count": integer_metric(row.get("comment_count")),
                "like_count": None,
                "favorite_count": None,
                "coin_count": None,
                "share_count": None,
                "danmaku_count": None,
            },
            "source_position": integer_metric(row.get("aid")),
            "observed_at": row.get("observed_at"),
        }
    if source_group == "stem":
        return {
            "uid": str(row["external_creator_id"]),
            "bvid": row["native_content_id"],
            "url": row["canonical_url"],
            "title": repair_mojibake(row.get("title", "")),
            "transient_text": repair_mojibake(
                " ".join(row.get("page_titles") or [])
            ),
            "published_at": row.get("published_at"),
            "duration_seconds": None,
            "metrics": {
                "view_count": integer_metric(row.get("views_text")),
                "comment_count": None,
                "like_count": None,
                "favorite_count": None,
                "coin_count": None,
                "share_count": None,
                "danmaku_count": None,
            },
            "source_position": integer_metric(row.get("publish_order_index")),
            "observed_at": row.get("observed_at"),
        }
    if source_group == "bio_geo":
        if row.get("included") is False:
            return None
        return {
            "uid": str(row["uid"]),
            "bvid": row["bvid"],
            "url": row["url"],
            "title": repair_mojibake(row.get("title", "")),
            "transient_text": repair_mojibake(
                f"{row.get('description', '')} {' '.join(row.get('tags') or [])}"
            ),
            "published_at": row.get("published_at"),
            "duration_seconds": COLLECTOR.duration_seconds(row.get("duration")),
            "metrics": {
                "view_count": integer_metric(row.get("play")),
                "comment_count": integer_metric(row.get("comments")),
                "like_count": integer_metric(row.get("likes")),
                "favorite_count": integer_metric(row.get("favorites")),
                "coin_count": integer_metric(row.get("coins")),
                "share_count": integer_metric(row.get("shares")),
                "danmaku_count": integer_metric(row.get("danmaku")),
            },
            "source_position": integer_metric(row.get("aid")),
            "observed_at": row.get("fetched_at") or row.get("observed_at"),
        }
    raise ValueError(f"unsupported source group: {source_group}")


def find_account_summary(
    uid: str,
    source_group: str,
    summary: dict[str, Any],
) -> dict[str, Any]:
    accounts = summary.get("accounts") or []
    for account in accounts:
        candidate = (
            account.get("uid")
            or account.get("external_creator_id")
            or account.get("creator_uid")
        )
        if str(candidate) == uid:
            return account
    raise ValueError(f"{source_group} summary has no account UID {uid}")


def summary_integer(account: dict[str, Any], *names: str) -> int | None:
    for name in names:
        value = integer_metric(account.get(name))
        if value is not None:
            return value
    return None


def compact_gap_reason(
    source_group: str,
    account: dict[str, Any],
    reported_total: int | None,
    examined: int,
) -> str | None:
    gap = summary_integer(
        account,
        "unresolved_submission_gap",
        "known_archive_gap",
        "known_archive_gap_count",
        "archive_gap",
    )
    if gap is None and reported_total is not None:
        gap = max(0, reported_total - examined)
    reasons = []
    limitation = account.get("limitation") or account.get("limited_reason")
    if limitation:
        reasons.append(str(limitation)[:400])
    failures = account.get("failures") or []
    if failures:
        pages = [
            str(failure.get("page"))
            for failure in failures
            if isinstance(failure, dict) and failure.get("page") is not None
        ]
        reasons.append(f"platform_risk_control_failed_pages:{','.join(pages) or 'unknown'}")
    if gap:
        reasons.append(f"known_public_archive_gap:{gap}")
    if source_group == "bio_geo":
        reasons.append("exact_author_search_fallback_not_authoritative_account_archive")
    return "; ".join(dict.fromkeys(reasons)) or None


def normalize() -> tuple[list[dict[str, Any]], dict[str, Any]]:
    args = parse_args()
    scopes = read_json_lines(Path(args.scopes))
    scope_by_uid = {
        str(scope["external_creator_id"]): scope
        for scope in scopes
    }
    if len(scope_by_uid) != len(scopes):
        raise ValueError("scope registry contains duplicate public accounts")

    sources = [
        (
            "humanities",
            read_json_lines(Path(args.humanities)),
            read_json(Path(args.humanities_summary)),
        ),
        (
            "stem",
            read_json_lines(Path(args.stem)),
            read_json(Path(args.stem_summary)),
        ),
        (
            "bio_geo",
            read_json_lines(Path(args.bio_geo)),
            read_json(Path(args.bio_geo_summary)),
        ),
    ]
    generated_at = datetime.now(timezone.utc)
    group_by_uid: dict[str, str] = {}
    source_summary_by_uid: dict[str, dict[str, Any]] = {}
    raw_rows_by_uid: dict[str, list[dict[str, Any]]] = defaultdict(list)

    for source_group, rows, summary in sources:
        for raw in rows:
            normalized = source_row(raw, source_group)
            if normalized is None:
                continue
            uid = normalized["uid"]
            if uid not in scope_by_uid:
                raise ValueError(f"{source_group} row references unknown UID {uid}")
            if uid in group_by_uid and group_by_uid[uid] != source_group:
                raise ValueError(f"UID {uid} appears in two parallel source groups")
            group_by_uid[uid] = source_group
            raw_rows_by_uid[uid].append(normalized)
        for uid, group in list(group_by_uid.items()):
            if group == source_group:
                source_summary_by_uid[uid] = find_account_summary(
                    uid, source_group, summary
                )

    missing_accounts = sorted(set(scope_by_uid) - set(raw_rows_by_uid))
    if missing_accounts:
        raise ValueError(f"source research produced no rows for UIDs: {missing_accounts}")

    inventory: list[dict[str, Any]] = []
    teacher_summaries = []
    for uid, scope in scope_by_uid.items():
        source_group = group_by_uid[uid]
        account_summary = source_summary_by_uid[uid]
        rows = raw_rows_by_uid[uid]
        unique_rows: dict[str, dict[str, Any]] = {}
        for row in rows:
            bvid = str(row["bvid"]).strip()
            if bvid:
                unique_rows[bvid] = row
        rows = list(unique_rows.values())
        missing_dates = [
            row["bvid"] for row in rows
            if parse_timestamp(row.get("published_at")) is None
        ]
        if missing_dates:
            raise ValueError(
                f"UID {uid} has {len(missing_dates)} rows without exact publication dates; "
                f"examples: {missing_dates[:5]}"
            )
        collection_run_id = stable_id(
            "methodology-teacher-video-run",
            scope["teacher_scope_id"],
            generated_at.isoformat(),
            source_group,
        )
        account_inventory = []
        for position, row in enumerate(rows, 1):
            published = parse_timestamp(row["published_at"])
            assert published is not None
            if published < WINDOW_START or published > WINDOW_END:
                raise ValueError(
                    f"{row['bvid']} publication date is outside the fixed window"
                )
            title = re.sub(r"<[^>]+>", "", row["title"]).strip()
            transient_text = str(row.get("transient_text") or "")
            topics = COLLECTOR.infer_topics(
                title, transient_text, scope["subjects"]
            )
            normalized_text = COLLECTOR.normalize_text(
                f"{title} {transient_text}"
            )
            classification, classification_evidence = COLLECTOR.classify_video(
                title, transient_text, scope["subjects"], topics
            )
            # This normalizer has no row-level exclusion output. Preserve an
            # out-of-scope observation as pending until the append-only scope
            # correction ledger is applied; never hard-code it as high school.
            if classification == "non_teaching_or_out_of_scope":
                classification = "pending_classification"
            observed = parse_timestamp(row.get("observed_at")) or generated_at
            event = {
                "id": stable_id(
                    "methodology-teacher-video-inventory",
                    collection_run_id,
                    row["bvid"],
                    int(published.timestamp()),
                ),
                "teacher_scope_id": scope["teacher_scope_id"],
                "collection_run_id": collection_run_id,
                "teacher_priority_event_ids": scope["teacher_priority_event_ids"],
                "supplied_name": scope["supplied_name"],
                "supplied_names": scope.get(
                    "supplied_names", [scope["supplied_name"]]
                ),
                "subjects": scope["subjects"],
                "track": "gaokao",
                "priority_level": "highest",
                "grading_mode": "none",
                "platform": "bilibili",
                "external_creator_id": uid,
                "resolved_display_name": scope["resolved_display_name"],
                "native_content_id": row["bvid"],
                "canonical_url": row["url"],
                "title": title,
                "published_at": iso_utc(published),
                "published_year": published.astimezone(BEIJING).year,
                "date_precision": "second",
                "duration_seconds": row["duration_seconds"],
                "public_metrics": row["metrics"],
                "classification": classification,
                "classification_evidence": classification_evidence,
                "grade_stages": COLLECTOR.infer_grade_stages(normalized_text),
                "revision_rounds": COLLECTOR.infer_revision_rounds(
                    normalized_text
                ),
                "topic_mappings": topics,
                "quality_grade": None,
                "recommendation_status": "pending_review",
                "rights_class": "link_only",
                "privacy_class": "public_creator_metadata_only",
                "source_page": max(1, (position - 1) // 50 + 1),
                "source_position": row["source_position"],
                "observed_at": iso_utc(observed),
                "recency_priorities": [],
            }
            account_inventory.append(event)
            inventory.append(event)

        published_values = [
            parse_timestamp(row["published_at"]) for row in rows
        ]
        published_values = [value for value in published_values if value is not None]
        reported_total = summary_integer(
            account_summary,
            "reported_total_uploads",
            "source_reported_total_submissions",
            "account_total_videos",
            "account_total_videos_from_user_search",
            "reported_public_upload_total",
            "total_uploads",
        )
        examined = summary_integer(
            account_summary,
            "window_video_count_inspected",
            "enumerated_unique_submissions",
            "matching_account_videos_in_window",
            "search_index_observed",
            "uploads_examined",
        ) or len(rows)
        pages = summary_integer(
            account_summary,
            "pages_fetched",
            "fetched_list_pages",
            "pages_examined",
        ) or max(1, (examined + 49) // 50)
        gap_reason = compact_gap_reason(
            source_group, account_summary, reported_total, examined
        )
        if "pagination_complete_for_public_archive_endpoint" in account_summary:
            source_complete = bool(
                account_summary["pagination_complete_for_public_archive_endpoint"]
            )
        elif "pagination_complete_for_window" in account_summary:
            source_complete = bool(
                account_summary["pagination_complete_for_window"]
            )
        else:
            source_complete = bool(account_summary.get("pagination_complete"))
        strict_complete = source_complete and gap_reason is None
        teacher_summaries.append({
            "collection_run_id": collection_run_id,
            "teacher_scope_id": scope["teacher_scope_id"],
            "supplied_name": scope["supplied_name"],
            "supplied_names": scope.get(
                "supplied_names", [scope["supplied_name"]]
            ),
            "subjects": scope["subjects"],
            "platform": "bilibili",
            "external_creator_id": uid,
            "resolved_display_name": scope["resolved_display_name"],
            "reported_public_upload_total": reported_total,
            "pages_examined": pages,
            "uploads_examined": examined,
            "date_unknown_uploads": 0,
            "window_inventory_rows": len(account_inventory),
            "classification_counts": {
                "high_school_teaching": len(account_inventory)
            },
            "newest_seen_at": iso_utc(max(published_values)),
            "oldest_seen_at": iso_utc(min(published_values)),
            "ten_year_boundary_reached": min(published_values) <= WINDOW_START,
            "pagination_complete": strict_complete,
            "source_surface_pagination_complete": source_complete,
            "gap_reason": gap_reason,
            "source_group": source_group,
            "started_at": iso_utc(generated_at),
            "completed_at": iso_utc(datetime.now(timezone.utc)),
        })

    assign_recency(inventory)
    inventory.sort(
        key=lambda row: (
            row["external_creator_id"],
            row["published_at"],
            row["native_content_id"],
        )
    )
    native_content_counts = Counter(
        row["native_content_id"] for row in inventory
    )
    duplicate_native_content_groups = sum(
        count > 1 for count in native_content_counts.values()
    )
    cross_account_association_events = sum(
        count - 1 for count in native_content_counts.values() if count > 1
    )
    summary = {
        "version": "methodology-teacher-video-inventory-v1",
        "generated_at": iso_utc(datetime.now(timezone.utc)),
        "window_start": "2016-07-24T00:00:00+08:00",
        "window_end": "2026-07-24T23:59:59.999+08:00",
        "collection_scope": (
            "all_publicly_enumerable_high_school_teaching_videos"
        ),
        "grading_mode": "none",
        "acquisition_priority": "highest",
        "freshness_policy": (
            "newer_publication_year_and_date_higher_within_same_topic"
        ),
        "teacher_names": len({
            name
            for scope in scopes
            for name in scope.get("supplied_names", [scope["supplied_name"]])
        }),
        "unique_public_accounts": len(scopes),
        "inventory_events": len(inventory),
        "unique_native_content_ids": len(native_content_counts),
        "duplicate_native_content_groups": duplicate_native_content_groups,
        "cross_account_association_events": cross_account_association_events,
        "unique_inventory_rows": len(inventory),
        "duplicate_alias_rows_merged": 0,
        "classification_counts": dict(Counter(
            row["classification"] for row in inventory
        )),
        "topic_mapped_rows": sum(bool(row["topic_mappings"]) for row in inventory),
        "recency_ranked_rows": sum(
            bool(row["recency_priorities"]) for row in inventory
        ),
        "pagination_complete_accounts": sum(
            row["pagination_complete"] for row in teacher_summaries
        ),
        "pagination_incomplete_accounts": sum(
            not row["pagination_complete"] for row in teacher_summaries
        ),
        "teachers": teacher_summaries,
        "source_research_groups": [
            "humanities_direct_account_api",
            "stem_public_list_surface",
            "biology_geography_exact_author_search_fallback",
        ],
        "exhaustive_claim": False,
        "exhaustive_boundary": (
            "Covered only public videos enumerable from the resolved Bilibili "
            "account/list/search surfaces used in this run. Private, deleted, "
            "hidden, region-restricted, paid-only, deindexed, risk-control-blocked, "
            "and other-platform videos are not claimed as collected."
        ),
    }
    output_path = Path(args.output)
    summary_path = Path(args.summary)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        "".join(
            json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n"
            for row in inventory
        ),
        encoding="utf-8",
    )
    summary_path.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    return inventory, summary


def assign_recency(rows: list[dict[str, Any]]) -> None:
    by_topic: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        for mapping in row["topic_mappings"]:
            by_topic[mapping["topic_key"]].append(row)
    for topic_key, values in by_topic.items():
        ordered = sorted(
            values,
            key=lambda row: (row["published_at"], row["native_content_id"], row["id"]),
            reverse=True,
        )
        newest_year = max(row["published_year"] for row in ordered)
        for rank, row in enumerate(ordered, 1):
            score = max(
                1000,
                10000 - (newest_year - row["published_year"]) * 1000,
            )
            row["recency_priorities"].append({
                "topic_key": topic_key,
                "recency_rank": rank,
                "recency_score_bps": score,
                "newest_year_for_topic": newest_year,
                "policy": "newer_publication_year_and_date_higher",
            })


if __name__ == "__main__":
    inventory_rows, summary_data = normalize()
    print(json.dumps({
        "inventory_rows": len(inventory_rows),
        "teacher_names": summary_data["teacher_names"],
        "unique_public_accounts": summary_data["unique_public_accounts"],
        "complete_accounts": summary_data["pagination_complete_accounts"],
        "incomplete_accounts": summary_data["pagination_incomplete_accounts"],
        "topic_mapped_rows": summary_data["topic_mapped_rows"],
        "recency_ranked_rows": summary_data["recency_ranked_rows"],
    }, ensure_ascii=False, indent=2))
