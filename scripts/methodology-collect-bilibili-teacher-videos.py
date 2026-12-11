#!/usr/bin/env python3
"""Enumerate public Bilibili uploads for user-prioritized high-school teachers.

This collector uses the same anonymous public API backend as agent-reach's
`bili user-videos` command. It stores only minimal public metadata and never
downloads media, subtitles, comments, avatars, cookies, or contact details.
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from bilibili_api import user


SUBJECT_NAMES = {
    "chinese": "语文",
    "math": "数学",
    "english": "英语",
    "physics": "物理",
    "chemistry": "化学",
    "biology": "生物",
    "history": "历史",
    "geography": "地理",
    "politics": "政治",
}

SUBJECT_TOPIC_ALIASES = {
    "chinese": {
        "文言文": ["文言", "实词", "虚词", "翻译"],
        "古诗词鉴赏": ["古诗", "诗歌", "诗词", "鉴赏"],
        "现代文阅读": ["现代文", "小说", "散文", "论述类", "实用类", "阅读题"],
        "作文": ["作文", "议论文", "写作", "审题立意", "素材"],
        "语言文字运用": ["语言文字", "成语", "病句", "语用", "补写"],
        "名篇名句默写": ["默写", "名篇名句"],
    },
    "math": {
        "集合与逻辑": ["集合", "命题", "充分必要"],
        "函数": ["函数", "指对", "指数", "对数", "零点"],
        "不等式": ["不等式", "均值不等式"],
        "导数": ["导数", "切线", "极值"],
        "三角函数": ["三角函数", "解三角形", "正弦", "余弦"],
        "平面向量": ["向量"],
        "数列": ["数列", "等差", "等比"],
        "立体几何": ["立体几何", "空间几何", "空间向量"],
        "解析几何": ["解析几何", "直线与圆", "圆锥曲线", "椭圆", "双曲线", "抛物线"],
        "概率统计": ["概率", "统计", "排列组合", "二项式", "随机变量"],
        "复数": ["复数"],
    },
    "english": {
        "词汇": ["词汇", "单词", "熟词生义", "词根"],
        "语法": ["语法", "时态", "从句", "非谓语", "虚拟语气", "倒装"],
        "阅读理解": ["阅读理解", "阅读题", "阅读"],
        "完形填空": ["完形"],
        "七选五": ["七选五", "7选5"],
        "语法填空": ["语法填空"],
        "应用文写作": ["应用文", "书信", "建议信"],
        "读后续写": ["读后续写", "续写"],
        "听力": ["听力"],
    },
    "physics": {
        "运动学": ["运动学", "匀变速", "追及", "图像"],
        "力与牛顿定律": ["受力", "牛顿", "摩擦力", "整体法", "隔离法"],
        "能量与动量": ["机械能", "功能关系", "动量", "碰撞"],
        "圆周与万有引力": ["圆周运动", "万有引力", "天体"],
        "电场": ["电场", "电势", "电容"],
        "恒定电流": ["电路", "恒定电流", "电学实验"],
        "磁场": ["磁场", "洛伦兹力"],
        "电磁感应": ["电磁感应", "楞次", "法拉第"],
        "热学": ["热学", "气体", "分子动理论"],
        "光学与原子物理": ["光学", "原子物理", "光电效应", "波粒"],
    },
    "chemistry": {
        "化学计量": ["物质的量", "化学计量", "阿伏伽德罗"],
        "离子反应": ["离子反应", "离子方程式"],
        "氧化还原": ["氧化还原", "配平"],
        "元素化合物": ["元素化合物", "无机", "金属", "非金属"],
        "有机化学": ["有机", "烃", "同分异构", "有机推断"],
        "反应速率与平衡": ["反应速率", "化学平衡", "平衡常数", "勒夏特列"],
        "水溶液": ["水溶液", "酸碱", "水解", "沉淀溶解"],
        "电化学": ["电化学", "原电池", "电解池"],
        "化学实验": ["化学实验", "实验题", "实验探究"],
        "化学反应原理": ["反应原理", "盖斯", "焓变"],
    },
    "biology": {
        "细胞": ["细胞", "细胞器", "细胞膜"],
        "细胞代谢": ["代谢", "光合作用", "呼吸作用", "酶", "ATP"],
        "遗传": ["遗传", "基因", "孟德尔", "伴性", "育种"],
        "变异与进化": ["变异", "进化", "染色体"],
        "稳态与调节": ["稳态", "神经调节", "体液调节", "免疫", "激素"],
        "生态": ["生态", "种群", "群落", "生态系统"],
        "生物技术与实验": ["生物技术", "实验", "PCR", "发酵", "基因工程"],
    },
    "history": {
        "中国古代史": ["先秦", "秦汉", "隋唐", "宋元", "明清", "中国古代史"],
        "中国近代史": ["晚清", "鸦片战争", "辛亥", "民国", "中国近代史"],
        "中国现代史": ["新中国", "改革开放", "中国现代史"],
        "世界古代史": ["古希腊", "古罗马", "中古", "世界古代史"],
        "世界近代史": ["工业革命", "资本主义", "资产阶级革命", "世界近代史"],
        "世界现代史": ["一战", "二战", "冷战", "世界现代史"],
        "史料与主观题": ["史料", "材料题", "主观题", "论述题"],
        "历史选择题": ["历史选择题", "选择题"],
    },
    "geography": {
        "地球与地图": ["地球与地图", "经纬网", "等高线", "地图"],
        "宇宙中的地球": ["宇宙", "太阳活动", "地球运动", "昼夜", "时区"],
        "大气运动": ["大气", "气压", "天气系统", "气候"],
        "水循环与洋流": ["水循环", "洋流", "河流", "水文"],
        "地貌形成": ["地貌", "地质", "内外力", "岩石"],
        "自然地理环境": ["自然带", "整体性", "差异性"],
        "人口与城市": ["人口", "城市", "城镇化"],
        "农业与工业": ["农业", "工业", "产业"],
        "交通与区位": ["交通", "区位"],
        "区域发展": ["区域", "资源", "环境", "可持续"],
        "地理综合题": ["综合题", "大题"],
        "地理选择题": ["地理选择题", "选择题"],
    },
    "politics": {
        "中国特色社会主义": ["中国特色社会主义", "社会主义"],
        "经济与社会": ["经济", "市场", "企业", "财政", "货币"],
        "政治与法治": ["政治", "法治", "国家", "政府", "人大"],
        "哲学与文化": ["哲学", "文化", "唯物", "辩证", "认识论"],
        "当代国际政治经济": ["国际政治", "国际关系", "经济全球化"],
        "法律与生活": ["法律", "民法", "合同", "侵权"],
        "逻辑与思维": ["逻辑", "思维"],
        "政治主观题": ["政治主观题", "材料题", "主观题"],
        "政治选择题": ["政治选择题", "选择题"],
    },
}

GENERIC_TEACHING_TERMS = [
    "高一", "高二", "高三", "高中", "高考", "新高考", "必修", "选择性必修",
    "一轮", "二轮", "三轮", "复习", "考点", "知识点", "真题", "模拟题",
    "讲解", "精讲", "课程", "课堂", "专题", "解题", "答题", "刷题", "训练",
]

NON_TEACHING_TERMS = [
    "vlog", "日常", "旅行", "探店", "开箱", "工位", "花絮", "团建", "招聘",
    "抽奖", "直播预告", "直播通知", "报名通知", "购课", "优惠", "拼团", "橱窗",
    "商务合作", "志愿填报", "院校推荐",
]


def parse_args() -> argparse.Namespace:
    now_beijing = datetime.now(timezone.utc).astimezone(
        timezone(timedelta(hours=8))
    )
    window_end = now_beijing.replace(
        hour=23, minute=59, second=59, microsecond=999000
    )
    try:
        window_start = window_end.replace(
            year=window_end.year - 10,
            hour=0,
            minute=0,
            second=0,
            microsecond=0,
        )
    except ValueError:
        # February 29 rolls to February 28 in a non-leap start year.
        window_start = window_end.replace(
            year=window_end.year - 10,
            month=2,
            day=28,
            hour=0,
            minute=0,
            second=0,
            microsecond=0,
        )
    parser = argparse.ArgumentParser()
    parser.add_argument("--teachers", required=True, help="JSONL teacher scope file")
    parser.add_argument("--output", required=True, help="Output inventory JSONL")
    parser.add_argument(
        "--exclusions",
        help="Output JSONL for within-window items excluded as clearly out of scope",
    )
    parser.add_argument("--summary", required=True, help="Output summary JSON")
    parser.add_argument("--window-start", default=window_start.isoformat())
    parser.add_argument("--window-end", default=window_end.isoformat())
    parser.add_argument("--page-size", type=int, default=50)
    parser.add_argument("--max-pages", type=int, default=500)
    parser.add_argument("--request-delay-ms", type=int, default=500)
    parser.add_argument("--retry-count", type=int, default=3)
    return parser.parse_args()


def read_json_lines(path: Path) -> list[dict[str, Any]]:
    rows = []
    for line_no, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError as exc:
            raise ValueError(f"{path}:{line_no}: invalid JSON: {exc}") from exc
    return rows


def parse_timestamp(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def to_utc_iso(timestamp: int) -> str:
    value = datetime.fromtimestamp(timestamp, tz=timezone.utc)
    # Keep a portable explicit offset. Unix time remains the ordering truth.
    return value.isoformat().replace("+00:00", "Z")


def stable_id(prefix: str, *values: Any) -> str:
    digest = hashlib.sha256("\x00".join(str(value) for value in values).encode("utf-8")).hexdigest()[:20]
    return f"{prefix}-{digest}"


def integer_metric(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return max(0, value)
    if isinstance(value, float) and value.is_integer():
        return max(0, int(value))
    if isinstance(value, str):
        normalized = value.strip()
        if normalized.isdigit():
            return int(normalized)
    return None


def duration_seconds(value: Any) -> int | None:
    if isinstance(value, int):
        return max(0, value)
    if not isinstance(value, str) or not value.strip():
        return None
    parts = value.strip().split(":")
    if not all(part.isdigit() for part in parts):
        return None
    numbers = [int(part) for part in parts]
    if len(numbers) == 2:
        return numbers[0] * 60 + numbers[1]
    if len(numbers) == 3:
        return numbers[0] * 3600 + numbers[1] * 60 + numbers[2]
    return None


def normalize_text(value: str) -> str:
    return re.sub(r"\s+", "", value.lower())


def infer_topics(title: str, description: str, subjects: list[str]) -> list[dict[str, Any]]:
    text = normalize_text(f"{title} {description}")
    topics = []
    for subject in subjects:
        for topic_name, aliases in SUBJECT_TOPIC_ALIASES.get(subject, {}).items():
            matched = [alias for alias in aliases if normalize_text(alias) in text]
            if matched:
                topics.append({
                    "topic_key": f"{subject}|{topic_name}",
                    "subject": subject,
                    "topic_name": topic_name,
                    "evidence_terms": matched[:6],
                    "confidence_bps": 8000 if len(matched) > 1 else 7000,
                })
    return topics


def infer_grade_stages(text: str) -> list[str]:
    values = []
    if "高一" in text or "必修一" in text or "必修1" in text:
        values.append("g1")
    if "高二" in text:
        values.append("g2")
    if "高三" in text or "高考" in text:
        values.append("g3")
    return values or ["unknown"]


def infer_revision_rounds(text: str) -> list[str]:
    values = []
    if "一轮" in text:
        values.append("first_round")
    if "二轮" in text:
        values.append("second_round")
    if "三轮" in text:
        values.append("third_round")
    if any(term in text for term in ["冲刺", "考前", "押题", "最后一课", "临门"]):
        values.append("sprint")
    if not values and any(term in text for term in ["同步", "必修", "高一", "高二"]):
        values.append("daily")
    return values or ["unknown"]


def classify_video(
    title: str,
    description: str,
    subjects: list[str],
    topics: list[dict[str, Any]],
) -> tuple[str, list[str]]:
    text = normalize_text(f"{title} {description}")
    high_school_terms = ["高中", "高一", "高二", "高三", "高考", "一轮", "二轮", "三轮"]
    middle_school_terms = ["初中", "中考", "七年级", "八年级", "九年级", "小学"]
    high_hits = [term for term in high_school_terms if normalize_text(term) in text]
    middle_hits = [term for term in middle_school_terms if normalize_text(term) in text]
    if middle_hits and not high_hits:
        return "non_teaching_or_out_of_scope", [f"公开标题/简介命中非高中学段：{term}" for term in middle_hits[:4]]
    if middle_hits and high_hits:
        return "pending_classification", [
            f"公开标题/简介同时命中高中与非高中学段：{', '.join((high_hits + middle_hits)[:6])}"
        ]
    subject_terms = [
        SUBJECT_NAMES.get(subject, subject)
        for subject in subjects
    ]
    positive = [
        term for term in [*GENERIC_TEACHING_TERMS, *subject_terms]
        if normalize_text(term) in text
    ]
    negative = [
        term for term in NON_TEACHING_TERMS
        if normalize_text(term) in text
    ]
    if high_hits and (topics or positive):
        return "high_school_teaching", [f"公开标题/简介命中：{term}" for term in (positive[:4] or topics[0]["evidence_terms"])]
    if negative:
        return "non_teaching_or_out_of_scope", [f"公开标题/简介命中非教学信号：{term}" for term in negative[:4]]
    return "pending_classification", ["公开标题和简介不足以可靠判断是否为高中教学视频；学科名或‘讲解’本身不构成高中学段证据"]


def validate_teacher_rows(rows: list[dict[str, Any]]) -> None:
    seen = set()
    for row in rows:
        required = [
            "teacher_scope_id", "supplied_name", "subjects", "platform",
            "external_creator_id", "resolved_display_name",
        ]
        missing = [key for key in required if key not in row]
        if missing:
            raise ValueError(f"teacher scope missing {missing}: {row}")
        if row["platform"] != "bilibili":
            raise ValueError(f"only bilibili scopes are supported: {row['teacher_scope_id']}")
        if not str(row["external_creator_id"]).isdigit():
            raise ValueError(f"invalid Bilibili UID: {row['external_creator_id']}")
        key = (row["platform"], str(row["external_creator_id"]))
        if key in seen:
            raise ValueError(f"duplicate public account scope: {key}")
        seen.add(key)
        if not row["subjects"] or any(subject not in SUBJECT_NAMES for subject in row["subjects"]):
            raise ValueError(f"invalid subjects: {row['teacher_scope_id']}")
        supplied_names = row.get("supplied_names", [row["supplied_name"]])
        if (
            not isinstance(supplied_names, list)
            or not supplied_names
            or any(not isinstance(name, str) or not name.strip() for name in supplied_names)
            or row["supplied_name"] not in supplied_names
        ):
            raise ValueError(
                f"supplied_names must preserve supplied_name: {row['teacher_scope_id']}"
            )


async def fetch_page(
    account: user.User,
    page: int,
    page_size: int,
    retries: int,
) -> dict[str, Any]:
    last_error: Exception | None = None
    for attempt in range(retries):
        try:
            return await account.get_videos(pn=page, ps=page_size)
        except Exception as exc:  # The upstream package exposes several API error types.
            last_error = exc
            if attempt + 1 < retries:
                await asyncio.sleep(2 ** attempt)
    assert last_error is not None
    raise last_error


async def collect_teacher(
    teacher: dict[str, Any],
    window_start: datetime,
    window_end: datetime,
    page_size: int,
    max_pages: int,
    delay_seconds: float,
    retries: int,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    collection_started_at = datetime.now(timezone.utc)
    uid = int(teacher["external_creator_id"])
    account = user.User(uid=uid)
    collection_run_id = stable_id(
        "methodology-teacher-video-run",
        teacher["teacher_scope_id"],
        collection_started_at.isoformat(),
    )
    inventory = []
    exclusions = []
    pages_examined = 0
    uploads_examined = 0
    within_window_uploads_examined = 0
    outside_window_uploads = 0
    missing_native_id_uploads = 0
    reported_total = None
    boundary_reached = False
    pagination_complete = False
    gap_reason = None
    date_unknown_count = 0
    oldest_seen: datetime | None = None
    newest_seen: datetime | None = None

    for page in range(1, max_pages + 1):
        try:
            data = await fetch_page(account, page, page_size, retries)
        except Exception as exc:
            gap_reason = f"page_{page}_failed:{type(exc).__name__}:{str(exc)[:240]}"
            break
        pages_examined += 1
        page_data = data.get("page", {})
        if reported_total is None:
            reported_total = integer_metric(page_data.get("count"))
        videos = data.get("list", {}).get("vlist", [])
        if not videos:
            pagination_complete = True
            break
        uploads_examined += len(videos)
        page_oldest: datetime | None = None

        for raw in videos:
            bvid = str(raw.get("bvid") or "").strip()
            title = re.sub(r"<[^>]+>", "", str(raw.get("title") or "")).strip()
            description = str(raw.get("description") or "")
            created = integer_metric(raw.get("created"))
            if created is None:
                date_unknown_count += 1
                exclusions.append({
                    "id": stable_id(
                        "methodology-teacher-video-exclusion",
                        collection_run_id,
                        bvid or raw.get("id") or page,
                        "date_unknown",
                    ),
                    "teacher_scope_id": teacher["teacher_scope_id"],
                    "collection_run_id": collection_run_id,
                    "supplied_names": teacher.get(
                        "supplied_names", [teacher["supplied_name"]]
                    ),
                    "subjects": teacher["subjects"],
                    "platform": "bilibili",
                    "external_creator_id": str(uid),
                    "native_content_id": bvid or None,
                    "canonical_url": (
                        f"https://www.bilibili.com/video/{bvid}" if bvid else None
                    ),
                    "title": title,
                    "published_at": None,
                    "exclusion_reason": "date_unknown_cannot_place_in_window",
                    "classification_evidence": [
                        "公开列表没有可验证的真实发布时间，不能猜测进入十年窗口"
                    ],
                    "acquisition_priority": "highest",
                    "grading_mode": "none",
                    "source_page": page,
                    "observed_at": collection_started_at.isoformat().replace(
                        "+00:00", "Z"
                    ),
                })
                continue
            published = datetime.fromtimestamp(created, tz=timezone.utc)
            newest_seen = published if newest_seen is None else max(newest_seen, published)
            oldest_seen = published if oldest_seen is None else min(oldest_seen, published)
            page_oldest = published if page_oldest is None else min(page_oldest, published)
            if published < window_start:
                outside_window_uploads += 1
                continue
            if published > window_end:
                outside_window_uploads += 1
                continue
            within_window_uploads_examined += 1
            if not bvid:
                missing_native_id_uploads += 1
                exclusions.append({
                    "id": stable_id(
                        "methodology-teacher-video-exclusion",
                        collection_run_id,
                        raw.get("id") or page,
                        created,
                        "missing_native_content_id",
                    ),
                    "teacher_scope_id": teacher["teacher_scope_id"],
                    "collection_run_id": collection_run_id,
                    "supplied_names": teacher.get(
                        "supplied_names", [teacher["supplied_name"]]
                    ),
                    "subjects": teacher["subjects"],
                    "platform": "bilibili",
                    "external_creator_id": str(uid),
                    "native_content_id": None,
                    "canonical_url": None,
                    "title": title,
                    "published_at": to_utc_iso(created),
                    "exclusion_reason": "missing_native_content_id",
                    "classification_evidence": [
                        "公开列表没有 BV 号，不能构造稳定内容身份"
                    ],
                    "acquisition_priority": "highest",
                    "grading_mode": "none",
                    "source_page": page,
                    "observed_at": collection_started_at.isoformat().replace(
                        "+00:00", "Z"
                    ),
                })
                continue
            topics = infer_topics(title, description, teacher["subjects"])
            classification, classification_evidence = classify_video(
                title, description, teacher["subjects"], topics
            )
            text = normalize_text(f"{title} {description}")
            event = {
                "id": stable_id(
                    "methodology-teacher-video-inventory",
                    collection_run_id,
                    bvid,
                    created,
                ),
                "teacher_scope_id": teacher["teacher_scope_id"],
                "collection_run_id": collection_run_id,
                "teacher_priority_event_ids": teacher.get("teacher_priority_event_ids", []),
                "supplied_name": teacher["supplied_name"],
                "supplied_names": teacher.get("supplied_names", [teacher["supplied_name"]]),
                "subjects": teacher["subjects"],
                "track": "gaokao",
                "priority_level": "highest",
                "grading_mode": "none",
                "platform": "bilibili",
                "external_creator_id": str(uid),
                "resolved_display_name": teacher["resolved_display_name"],
                "native_content_id": bvid,
                "canonical_url": f"https://www.bilibili.com/video/{bvid}",
                "title": title,
                "published_at": to_utc_iso(created),
                "published_year": published.year,
                "date_precision": "second",
                "duration_seconds": duration_seconds(raw.get("length")),
                "public_metrics": {
                    "view_count": integer_metric(raw.get("play")),
                    "comment_count": integer_metric(raw.get("comment")),
                    "like_count": None,
                    "favorite_count": None,
                    "coin_count": None,
                    "share_count": None,
                    "danmaku_count": None,
                },
                "classification": classification,
                "classification_evidence": classification_evidence,
                "grade_stages": infer_grade_stages(text),
                "revision_rounds": infer_revision_rounds(text),
                "topic_mappings": topics,
                "quality_grade": None,
                "recommendation_status": "pending_review",
                "rights_class": "link_only",
                "privacy_class": "public_creator_metadata_only",
                "source_page": page,
                "source_position": int(raw.get("id") or 0),
                "observed_at": collection_started_at.isoformat().replace("+00:00", "Z"),
            }
            if classification == "non_teaching_or_out_of_scope":
                exclusions.append({
                    "id": stable_id(
                        "methodology-teacher-video-exclusion",
                        collection_run_id,
                        bvid,
                        created,
                        classification,
                    ),
                    "teacher_scope_id": teacher["teacher_scope_id"],
                    "collection_run_id": collection_run_id,
                    "supplied_names": event["supplied_names"],
                    "subjects": event["subjects"],
                    "platform": event["platform"],
                    "external_creator_id": event["external_creator_id"],
                    "native_content_id": event["native_content_id"],
                    "canonical_url": event["canonical_url"],
                    "title": event["title"],
                    "published_at": event["published_at"],
                    "exclusion_reason": classification,
                    "classification_evidence": classification_evidence,
                    "acquisition_priority": "highest",
                    "grading_mode": "none",
                    "source_page": page,
                    "observed_at": event["observed_at"],
                })
            else:
                inventory.append(event)

        if page_oldest is not None and page_oldest < window_start:
            boundary_reached = True
            pagination_complete = True
            break
        if len(videos) < page_size:
            pagination_complete = True
            break
        if reported_total is not None and uploads_examined >= reported_total:
            pagination_complete = True
            break
        await asyncio.sleep(delay_seconds)
    else:
        gap_reason = f"max_pages_reached:{max_pages}"

    counts = Counter(row["classification"] for row in inventory)
    exclusion_counts = Counter(row["exclusion_reason"] for row in exclusions)
    collection_completed_at = datetime.now(timezone.utc)
    summary = {
        "collection_run_id": collection_run_id,
        "teacher_scope_id": teacher["teacher_scope_id"],
        "supplied_name": teacher["supplied_name"],
        "supplied_names": teacher.get("supplied_names", [teacher["supplied_name"]]),
        "subjects": teacher["subjects"],
        "platform": "bilibili",
        "external_creator_id": str(uid),
        "resolved_display_name": teacher["resolved_display_name"],
        "reported_public_upload_total": reported_total,
        "pages_examined": pages_examined,
        "uploads_examined": uploads_examined,
        "within_window_uploads_examined": within_window_uploads_examined,
        "outside_window_uploads": outside_window_uploads,
        "date_unknown_uploads": date_unknown_count,
        "missing_native_id_uploads": missing_native_id_uploads,
        "window_inventory_rows": len(inventory),
        "exclusion_ledger_rows": len(exclusions),
        "classification_counts": dict(sorted(counts.items())),
        "exclusion_counts": dict(sorted(exclusion_counts.items())),
        "newest_seen_at": newest_seen.isoformat().replace("+00:00", "Z") if newest_seen else None,
        "oldest_seen_at": oldest_seen.isoformat().replace("+00:00", "Z") if oldest_seen else None,
        "ten_year_boundary_reached": boundary_reached,
        "pagination_complete": pagination_complete,
        "gap_reason": gap_reason,
        "started_at": collection_started_at.isoformat().replace("+00:00", "Z"),
        "completed_at": collection_completed_at.isoformat().replace("+00:00", "Z"),
    }
    return inventory, exclusions, summary


def assign_recency(rows: list[dict[str, Any]]) -> None:
    by_topic: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        for mapping in row["topic_mappings"]:
            by_topic[mapping["topic_key"]].append(row)
    for topic_key, values in by_topic.items():
        ordered = sorted(
            values,
            key=lambda row: (
                row["published_at"],
                row["native_content_id"],
                row["id"],
            ),
            reverse=True,
        )
        newest_year = max(row["published_year"] for row in ordered)
        for rank, row in enumerate(ordered, 1):
            score = max(1000, 10000 - (newest_year - row["published_year"]) * 1000)
            row.setdefault("recency_priorities", []).append({
                "topic_key": topic_key,
                "recency_rank": rank,
                "recency_score_bps": score,
                "newest_year_for_topic": newest_year,
                "policy": "newer_publication_year_and_date_higher",
            })
    for row in rows:
        row.setdefault("recency_priorities", [])


async def main() -> int:
    args = parse_args()
    teacher_path = Path(args.teachers).resolve()
    output_path = Path(args.output).resolve()
    exclusions_path = (
        Path(args.exclusions).resolve()
        if args.exclusions
        else output_path.with_name(
            f"{output_path.stem.removesuffix('-inventory')}-exclusions"
            f"{output_path.suffix}"
        )
    )
    summary_path = Path(args.summary).resolve()
    teachers = read_json_lines(teacher_path)
    validate_teacher_rows(teachers)
    window_start = parse_timestamp(args.window_start)
    window_end = parse_timestamp(args.window_end)
    if window_start >= window_end:
        raise ValueError("window start must be earlier than window end")

    all_inventory = []
    all_exclusions = []
    teacher_summaries = []
    for teacher in teachers:
        inventory, exclusions, summary = await collect_teacher(
            teacher,
            window_start,
            window_end,
            args.page_size,
            args.max_pages,
            args.request_delay_ms / 1000,
            args.retry_count,
        )
        all_inventory.extend(inventory)
        all_exclusions.extend(exclusions)
        teacher_summaries.append(summary)
        print(json.dumps(summary, ensure_ascii=False), file=sys.stderr)

    by_account_native_id = {}
    duplicate_within_account_rows = 0
    for row in all_inventory:
        key = (
            row["platform"],
            row["external_creator_id"],
            row["native_content_id"],
        )
        current = by_account_native_id.get(key)
        if current is None:
            by_account_native_id[key] = row
            continue
        duplicate_within_account_rows += 1
        current["teacher_priority_event_ids"] = sorted(set(
            current["teacher_priority_event_ids"] + row["teacher_priority_event_ids"]
        ))
        current["supplied_names"] = sorted(set(
            current["supplied_names"] + row["supplied_names"]
        ))
        current["subjects"] = sorted(set(current["subjects"] + row["subjects"]))

    inventory = sorted(
        by_account_native_id.values(),
        key=lambda row: (
            row["external_creator_id"],
            row["published_at"],
            row["native_content_id"],
        ),
    )
    assign_recency(inventory)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        "".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n" for row in inventory),
        encoding="utf-8",
    )
    exclusions_path.parent.mkdir(parents=True, exist_ok=True)
    exclusions_path.write_text(
        "".join(
            json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n"
            for row in all_exclusions
        ),
        encoding="utf-8",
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
    account_reported_vs_examined_gap = sum(
        max(
            0,
            (teacher_summary["reported_public_upload_total"] or 0)
            - teacher_summary["uploads_examined"],
        )
        for teacher_summary in teacher_summaries
        if teacher_summary["reported_public_upload_total"] is not None
    )
    summary = {
        "version": "methodology-teacher-video-inventory-v1",
        "generated_at": datetime.now(timezone.utc).isoformat().replace("+00:00", "Z"),
        "window_start": args.window_start,
        "window_end": args.window_end,
        "collection_scope": "all_publicly_enumerable_high_school_teaching_videos",
        "grading_mode": "none",
        "acquisition_priority": "highest",
        "freshness_policy": "newer_publication_year_and_date_higher_within_same_topic",
        "teacher_names": len({
            name
            for teacher in teachers
            for name in teacher.get("supplied_names", [teacher["supplied_name"]])
        }),
        "unique_public_accounts": len({
            (row["platform"], row["external_creator_id"]) for row in teachers
        }),
        "inventory_events": len(inventory),
        "unique_native_content_ids": len(native_content_counts),
        "duplicate_native_content_groups": duplicate_native_content_groups,
        "cross_account_association_events": cross_account_association_events,
        "unique_inventory_rows": len(inventory),
        "duplicate_within_account_rows_merged": duplicate_within_account_rows,
        "duplicate_alias_rows_merged": duplicate_within_account_rows,
        "classification_counts": dict(sorted(Counter(
            row["classification"] for row in inventory
        ).items())),
        "exclusion_ledger_rows": len(all_exclusions),
        "exclusion_counts": dict(sorted(Counter(
            row["exclusion_reason"] for row in all_exclusions
        ).items())),
        "topic_mapped_rows": sum(bool(row["topic_mappings"]) for row in inventory),
        "recency_ranked_rows": sum(bool(row["recency_priorities"]) for row in inventory),
        "pagination_complete_accounts": sum(
            summary["pagination_complete"] for summary in teacher_summaries
        ),
        "pagination_incomplete_accounts": sum(
            not summary["pagination_complete"] for summary in teacher_summaries
        ),
        "teachers": teacher_summaries,
        "surface_count_audit": {
            "account_reported_upload_total": sum(
                teacher_summary["reported_public_upload_total"] or 0
                for teacher_summary in teacher_summaries
            ),
            "uploads_examined": sum(
                teacher_summary["uploads_examined"]
                for teacher_summary in teacher_summaries
            ),
            "account_reported_vs_examined_gap": (
                account_reported_vs_examined_gap
            ),
            "within_window_uploads_examined": sum(
                teacher_summary["within_window_uploads_examined"]
                for teacher_summary in teacher_summaries
            ),
            "exclusion_ledger_rows": len(all_exclusions),
            "exclusion_audit_status": "row_level_ledger_written",
            "exclusion_ledger_path": str(exclusions_path),
        },
        "exhaustive_claim": False,
        "exhaustive_boundary": (
            "Only public uploads enumerable from each resolved Bilibili account are covered. "
            "Private, deleted, region-restricted, hidden, unindexed, and other-platform videos "
            "are not claimed as collected."
        ),
    }
    summary_path.parent.mkdir(parents=True, exist_ok=True)
    summary_path.write_text(
        json.dumps(summary, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
