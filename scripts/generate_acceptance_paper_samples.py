"""Generate de-identified Gaokao math paper samples for technical acceptance.

The generated content is synthetic. It contains no real student, teacher,
school, account, phone, address, or other identifying information.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from pathlib import Path

import pdfplumber
from PIL import Image
from pypdf import PdfReader
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


ROOT = Path(__file__).resolve().parents[1]
PDF_OUTPUT = ROOT / "output" / "pdf" / "gaokao_math_answered_acceptance_sample.pdf"
PNG_OUTPUT = (
    ROOT
    / "output"
    / "acceptance-samples"
    / "gaokao_math_answered_sample_page1.png"
)
TMP_DIR = ROOT / "tmp" / "pdfs"
RENDER_PREFIX = TMP_DIR / "gaokao_math_acceptance_render"

FONT_REGULAR_PATH = Path(r"C:\Windows\Fonts\simhei.ttf")
FONT_HAND_PATH = Path(r"C:\Windows\Fonts\simkai.ttf")
FONT_REGULAR = "AcceptanceSans"
FONT_HAND = "AcceptanceHand"

PAGE_W, PAGE_H = A4
MARGIN = 42
CONTENT_W = PAGE_W - MARGIN * 2

INK = colors.HexColor("#182438")
MUTED = colors.HexColor("#667085")
LINE = colors.HexColor("#D7DEE9")
PAPER = colors.HexColor("#F7F9FC")
BLUE = colors.HexColor("#155EEF")
BLUE_BG = colors.HexColor("#EEF4FF")
RED = colors.HexColor("#C4320A")
RED_BG = colors.HexColor("#FFF3F0")
GREEN = colors.HexColor("#067647")
GREEN_BG = colors.HexColor("#ECFDF3")

DISCLAIMER = "仅用于技术验收、非真实学生数据 | 不含姓名、学校、账号及联系方式"


def register_fonts() -> None:
    for font_path in (FONT_REGULAR_PATH, FONT_HAND_PATH):
        if not font_path.exists():
            raise FileNotFoundError(f"Required Chinese font not found: {font_path}")
    pdfmetrics.registerFont(TTFont(FONT_REGULAR, str(FONT_REGULAR_PATH)))
    pdfmetrics.registerFont(TTFont(FONT_HAND, str(FONT_HAND_PATH)))


def wrap_text(text: str, font_name: str, font_size: float, max_width: float) -> list[str]:
    """Wrap mixed Chinese/Latin text by measured glyph width."""
    lines: list[str] = []
    for paragraph in text.splitlines() or [""]:
        if not paragraph:
            lines.append("")
            continue
        current = ""
        for char in paragraph:
            candidate = current + char
            if current and pdfmetrics.stringWidth(candidate, font_name, font_size) > max_width:
                lines.append(current)
                current = char
            else:
                current = candidate
        if current:
            lines.append(current)
    return lines


def draw_wrapped(
    c: canvas.Canvas,
    text: str,
    x: float,
    y: float,
    max_width: float,
    *,
    font_name: str = FONT_REGULAR,
    font_size: float = 10.2,
    leading: float = 14.5,
    color: colors.Color = INK,
    max_lines: int | None = None,
) -> float:
    lines = wrap_text(text, font_name, font_size, max_width)
    if max_lines is not None and len(lines) > max_lines:
        lines = lines[:max_lines]
        if lines:
            suffix = "..."
            while lines[-1] and pdfmetrics.stringWidth(
                lines[-1] + suffix, font_name, font_size
            ) > max_width:
                lines[-1] = lines[-1][:-1]
            lines[-1] += suffix
    c.setFont(font_name, font_size)
    c.setFillColor(color)
    for line in lines:
        c.drawString(x, y, line)
        y -= leading
    return y


def draw_banner(c: canvas.Canvas, page_no: int, total_pages: int) -> None:
    c.setFillColor(colors.HexColor("#7A271A"))
    c.roundRect(MARGIN, PAGE_H - 56, CONTENT_W, 28, 7, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont(FONT_REGULAR, 10.2)
    c.drawString(MARGIN + 14, PAGE_H - 46, DISCLAIMER)
    c.setFont(FONT_REGULAR, 9)
    page_text = f"第 {page_no} / {total_pages} 页"
    c.drawRightString(PAGE_W - MARGIN - 14, PAGE_H - 46, page_text)


def draw_footer(c: canvas.Canvas, page_no: int) -> None:
    c.setStrokeColor(LINE)
    c.line(MARGIN, 42, PAGE_W - MARGIN, 42)
    c.setFont(FONT_REGULAR, 8.4)
    c.setFillColor(MUTED)
    c.drawString(MARGIN, 27, "合成验收样本编号：DEMO-MATH-HN-001")
    c.drawRightString(
        PAGE_W - MARGIN,
        27,
        f"技术验收用途 | 页面 {page_no}",
    )


def draw_title(c: canvas.Canvas, subtitle: str) -> None:
    c.setFillColor(INK)
    c.setFont(FONT_REGULAR, 18)
    c.drawString(MARGIN, PAGE_H - 88, "高三数学阶段诊断 - 已作答样卷")
    c.setFillColor(MUTED)
    c.setFont(FONT_REGULAR, 9.5)
    c.drawRightString(PAGE_W - MARGIN, PAGE_H - 86, subtitle)


def draw_score_badge(
    c: canvas.Canvas,
    x: float,
    y: float,
    earned: int,
    maximum: int,
) -> None:
    badge_w, badge_h = 80, 24
    c.setFillColor(GREEN_BG if earned == maximum else RED_BG)
    c.roundRect(x - badge_w, y - badge_h + 4, badge_w, badge_h, 6, fill=1, stroke=0)
    c.setFillColor(GREEN if earned == maximum else RED)
    c.setFont(FONT_REGULAR, 10)
    c.drawCentredString(x - badge_w / 2, y - 13, f"得分 {earned} / {maximum}")


def draw_question_card(
    c: canvas.Canvas,
    *,
    y_top: float,
    height: float,
    number: str,
    question: str,
    answer: str,
    teacher: str,
    earned: int,
    maximum: int,
    question_lines: int,
    answer_lines: int,
    teacher_lines: int = 2,
) -> float:
    x = MARGIN
    y_bottom = y_top - height
    c.setFillColor(colors.white)
    c.setStrokeColor(LINE)
    c.roundRect(x, y_bottom, CONTENT_W, height, 8, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#344054"))
    c.roundRect(x + 12, y_top - 34, 40, 22, 5, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont(FONT_REGULAR, 10.5)
    c.drawCentredString(x + 32, y_top - 27, f"第{number}题")
    draw_score_badge(c, x + CONTENT_W - 12, y_top - 12, earned, maximum)

    q_y = y_top - 48
    q_y = draw_wrapped(
        c,
        question,
        x + 14,
        q_y,
        CONTENT_W - 28,
        font_size=10.1,
        leading=14,
        max_lines=question_lines,
    )

    answer_top = q_y - 4
    answer_height = max(36, answer_lines * 14 + 22)
    c.setFillColor(BLUE_BG)
    c.roundRect(
        x + 12,
        answer_top - answer_height + 5,
        CONTENT_W - 24,
        answer_height,
        5,
        fill=1,
        stroke=0,
    )
    c.setFillColor(BLUE)
    c.setFont(FONT_REGULAR, 8.8)
    c.drawString(x + 20, answer_top - 9, "学生作答")
    draw_wrapped(
        c,
        answer,
        x + 76,
        answer_top - 9,
        CONTENT_W - 104,
        font_name=FONT_HAND,
        font_size=10.5,
        leading=14,
        color=BLUE,
        max_lines=answer_lines,
    )

    teacher_y = answer_top - answer_height - 9
    c.setFillColor(RED)
    c.setFont(FONT_REGULAR, 8.8)
    c.drawString(x + 16, teacher_y, "教师批注")
    draw_wrapped(
        c,
        teacher,
        x + 74,
        teacher_y,
        CONTENT_W - 100,
        font_size=9.5,
        leading=13,
        color=RED,
        max_lines=teacher_lines,
    )
    return y_bottom


def draw_metadata(c: canvas.Canvas) -> None:
    y_top = PAGE_H - 108
    h = 54
    c.setFillColor(PAPER)
    c.setStrokeColor(LINE)
    c.roundRect(MARGIN, y_top - h, CONTENT_W, h, 7, fill=1, stroke=1)
    fields = [
        ("年级", "高三"),
        ("科目", "数学"),
        ("地区", "河南"),
        ("赛道", "普通高考"),
        ("试卷总分", "60"),
        ("本次得分", "42"),
    ]
    cell_w = CONTENT_W / len(fields)
    for i, (label, value) in enumerate(fields):
        x = MARGIN + i * cell_w
        if i:
            c.setStrokeColor(LINE)
            c.line(x, y_top - h + 10, x, y_top - 10)
        c.setFillColor(MUTED)
        c.setFont(FONT_REGULAR, 8.3)
        c.drawCentredString(x + cell_w / 2, y_top - 19, label)
        c.setFillColor(INK)
        c.setFont(FONT_REGULAR, 11.5)
        c.drawCentredString(x + cell_w / 2, y_top - 40, value)


def page_one(c: canvas.Canvas) -> None:
    draw_banner(c, 1, 3)
    draw_title(c, "选择题与填空题 | 20 分")
    draw_metadata(c)

    y = PAGE_H - 178
    y = draw_question_card(
        c,
        y_top=y,
        height=136,
        number="1",
        question="已知函数 f(x)=x^2-4x+3，则函数 f(x) 在区间 (-∞,2] 上的单调性为（ ）。 A.递增  B.递减  C.先增后减  D.无法判断",
        answer="选 B。配方得 f(x)=(x-2)^2-1，x≤2 时随 x 增大而减小。",
        teacher="判断正确，理由完整。√",
        earned=5,
        maximum=5,
        question_lines=2,
        answer_lines=1,
        teacher_lines=1,
    )
    y -= 9
    y = draw_question_card(
        c,
        y_top=y,
        height=126,
        number="2",
        question="若 sin α=3/5，且 α 为第二象限角，则 cos α 的值为（ ）。 A.-4/5  B.4/5  C.-3/5  D.3/5",
        answer="cos α=sqrt(1-sin^2 α)=4/5，选 B。",
        teacher="× 第二象限 cos α<0，正确答案 A；遗漏象限条件，本题计 0 分。",
        earned=0,
        maximum=5,
        question_lines=2,
        answer_lines=1,
        teacher_lines=1,
    )
    y -= 9
    y = draw_question_card(
        c,
        y_top=y,
        height=118,
        number="3",
        question="等差数列 {a_n} 中，a_1=1，公差 d=2，则 a_10=________。",
        answer="a_10=a_1+9d=1+18=19。",
        teacher="计算正确。√",
        earned=5,
        maximum=5,
        question_lines=1,
        answer_lines=1,
        teacher_lines=1,
    )
    y -= 9
    draw_question_card(
        c,
        y_top=y,
        height=126,
        number="4",
        question="已知向量 a=(1,2)，b=(m,-1)，若 a 与 b 垂直，求实数 m。",
        answer="a·b=1×m+2×(-1)=m-2=0，所以 m=2。",
        teacher="结论正确；未明确写出“由 a·b=0”，规范性扣 1 分。",
        earned=4,
        maximum=5,
        question_lines=1,
        answer_lines=1,
        teacher_lines=1,
    )
    draw_footer(c, 1)
    c.showPage()


def page_two(c: canvas.Canvas) -> None:
    draw_banner(c, 2, 3)
    draw_title(c, "解答题 | 24 分")
    y = PAGE_H - 112

    y = draw_question_card(
        c,
        y_top=y,
        height=302,
        number="5",
        question=(
            "（12分）已知函数 f(x)=x^3-3x^2+2。\n"
            "（1）求 f(x) 的单调区间；（2）求 f(x) 在区间 [0,3] 上的最大值与最小值。"
        ),
        answer=(
            "f'(x)=3x^2-6x=3x(x-2)。\n"
            "令 f'(x)>0，得到 x<0 或 x>2；令 f'(x)<0，得到 0<x<2。\n"
            "所以递增区间为 (-∞,0) 和 (2,+∞)，递减区间为 (0,2)。\n"
            "f(0)=2，f(2)=-2，f(3)=2，因此最大值是 2，最小值是 -2。"
        ),
        teacher=(
            "导数、临界点和端点函数值均正确。符号表未画出，且区间端点书写不够规范，扣 2 分。\n"
            "知识标签：导数与单调性；闭区间最值。"
        ),
        earned=10,
        maximum=12,
        question_lines=3,
        answer_lines=7,
        teacher_lines=3,
    )
    y -= 14
    draw_question_card(
        c,
        y_top=y,
        height=300,
        number="6",
        question=(
            "（12分）袋中有 3 个红球和 2 个蓝球，除颜色外完全相同。无放回依次取 2 个球。\n"
            "（1）求两球颜色相同的概率；（2）已知第一球为红球，求第二球仍为红球的概率。"
        ),
        answer=(
            "（1）颜色相同包括红红或蓝蓝。P=3/5×2/5+2/5×1/5=8/25。\n"
            "（2）第一球取红后还剩 2 红 2 蓝，所以 P=2/4=1/2。"
        ),
        teacher=(
            "（1）无放回抽取后分母应由 5 变为 4，正确结果为 3/5×2/4+2/5×1/4=2/5，本问扣 4 分。\n"
            "（2）条件概率思路与结果正确。知识标签：古典概型；无放回抽样。"
        ),
        earned=8,
        maximum=12,
        question_lines=3,
        answer_lines=4,
        teacher_lines=4,
    )
    draw_footer(c, 2)
    c.showPage()


def draw_summary_table(c: canvas.Canvas, y_top: float) -> float:
    x = MARGIN
    headers = ["题号", "1", "2", "3", "4", "5", "6", "7", "合计"]
    earned = ["得分", "5", "0", "5", "4", "10", "8", "10", "42"]
    maximum = ["满分", "5", "5", "5", "5", "12", "12", "16", "60"]
    rows = [headers, earned, maximum]
    h = 72
    label_w = 56
    other_w = (CONTENT_W - label_w) / 8
    widths = [label_w] + [other_w] * 8
    row_h = h / 3
    y_bottom = y_top - h
    c.setStrokeColor(LINE)
    c.setFillColor(colors.white)
    c.roundRect(x, y_bottom, CONTENT_W, h, 6, fill=1, stroke=1)
    y = y_top
    for row_index, row in enumerate(rows):
        cur_x = x
        if row_index == 0:
            c.setFillColor(PAPER)
            c.rect(x, y - row_h, CONTENT_W, row_h, fill=1, stroke=0)
        for col_index, value in enumerate(row):
            w = widths[col_index]
            if col_index:
                c.setStrokeColor(LINE)
                c.line(cur_x, y_bottom, cur_x, y_top)
            c.setFillColor(INK if row_index != 1 else BLUE)
            c.setFont(FONT_REGULAR, 9.5)
            c.drawCentredString(cur_x + w / 2, y - 16, value)
            cur_x += w
        y -= row_h
        if row_index < 2:
            c.setStrokeColor(LINE)
            c.line(x, y, x + CONTENT_W, y)
    return y_bottom


def page_three(c: canvas.Canvas) -> None:
    draw_banner(c, 3, 3)
    draw_title(c, "综合题与阅卷汇总 | 16 分")
    y = PAGE_H - 112
    y = draw_question_card(
        c,
        y_top=y,
        height=362,
        number="7",
        question=(
            "（16分）已知椭圆 C：x^2/4+y^2=1。直线 l：y=kx+1 与椭圆交于 A、B 两点。\n"
            "（1）求 k 的取值范围；（2）若线段 AB 的中点为 M，求 M 的轨迹方程。"
        ),
        answer=(
            "把 y=kx+1 代入椭圆：x^2/4+(kx+1)^2=1。\n"
            "整理得 (k^2+1/4)x^2+2kx=0。要有两个交点，所以判别式 Δ>0。\n"
            "Δ=(2k)^2，得到 k≠0。\n"
            "设两根为 x_1、x_2，则 x_1+x_2=-2k/(k^2+1/4)。\n"
            "中点横坐标 x_M=(x_1+x_2)/2，纵坐标 y_M=kx_M+1。\n"
            "后续消元不会。"
        ),
        teacher=(
            "代入与韦达定理方向正确。原方程有一根恒为 x=0，k=0 时为相切情形；应结合交点重合判断。\n"
            "第（2）问列出中点坐标关系，未完成消参。过程分 10 分。知识标签：直线与椭圆；判别式；中点弦。"
        ),
        earned=10,
        maximum=16,
        question_lines=3,
        answer_lines=9,
        teacher_lines=4,
    )

    c.setFillColor(INK)
    c.setFont(FONT_REGULAR, 12)
    c.drawString(MARGIN, y - 27, "阅卷汇总")
    y = draw_summary_table(c, y - 40)

    summary_top = y - 18
    summary_h = 118
    c.setFillColor(RED_BG)
    c.setStrokeColor(colors.HexColor("#FFD6CC"))
    c.roundRect(MARGIN, summary_top - summary_h, CONTENT_W, summary_h, 7, fill=1, stroke=1)
    c.setFillColor(RED)
    c.setFont(FONT_REGULAR, 10.5)
    c.drawString(MARGIN + 14, summary_top - 22, "教师总评（合成批注）")
    draw_wrapped(
        c,
        "总分 42/60。主要失分：三角函数象限判断、无放回概率分母、圆锥曲线判别式与消参。",
        MARGIN + 14,
        summary_top - 43,
        CONTENT_W - 28,
        font_size=9.6,
        leading=14,
        color=RED,
        max_lines=2,
    )
    draw_wrapped(
        c,
        "建议：先订正第 2、6、7 题；再完成“条件信息检查 → 规范步骤 → 同类变式 → 24 小时复测”的闭环。",
        MARGIN + 14,
        summary_top - 76,
        CONTENT_W - 28,
        font_size=9.6,
        leading=14,
        color=RED,
        max_lines=2,
    )
    draw_footer(c, 3)
    c.showPage()


def create_pdf() -> None:
    PDF_OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(PDF_OUTPUT), pagesize=A4, pageCompression=1)
    c.setTitle("高三数学已作答试卷技术验收样本")
    c.setAuthor("Synthetic acceptance fixture")
    c.setSubject("仅用于技术验收、非真实学生数据")
    page_one(c)
    page_two(c)
    page_three(c)
    c.save()


def locate_pdftoppm() -> Path:
    fallback = Path(
        r"C:\Users\liyang2\.cache\codex-runtimes\codex-primary-runtime\dependencies"
        r"\native\poppler\Library\bin\pdftoppm.exe"
    )
    if fallback.exists():
        return fallback
    on_path = shutil.which("pdftoppm")
    if on_path:
        return Path(on_path)
    raise FileNotFoundError("pdftoppm was not found on PATH or in the bundled runtime")


def render_pdf() -> list[Path]:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    for old_render in TMP_DIR.glob(f"{RENDER_PREFIX.name}-*.png"):
        old_render.unlink()
    subprocess.run(
        [
            str(locate_pdftoppm()),
            "-png",
            "-r",
            "180",
            str(PDF_OUTPUT),
            str(RENDER_PREFIX),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    rendered = sorted(TMP_DIR.glob(f"{RENDER_PREFIX.name}-*.png"))
    if len(rendered) != 3:
        raise RuntimeError(f"Expected 3 rendered pages, got {len(rendered)}")
    PNG_OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(rendered[0], PNG_OUTPUT)
    return rendered


def verify_artifacts(rendered: list[Path]) -> dict[str, object]:
    reader = PdfReader(str(PDF_OUTPUT))
    if len(reader.pages) != 3:
        raise RuntimeError(f"Expected 3 PDF pages, got {len(reader.pages)}")

    with pdfplumber.open(PDF_OUTPUT) as pdf:
        extracted_pages = [page.extract_text() or "" for page in pdf.pages]
    extracted_text = "\n\n===== PAGE BREAK =====\n\n".join(extracted_pages)
    (TMP_DIR / "gaokao_math_acceptance_extracted_text.txt").write_text(
        extracted_text,
        encoding="utf-8",
    )

    required_markers = [
        "仅用于技术验收",
        "非真实学生数据",
        "学生作答",
        "教师批注",
        "得分",
        "42/60",
        "DEMO-MATH-HN-001",
    ]
    missing = [marker for marker in required_markers if marker not in extracted_text]
    if missing:
        raise RuntimeError(f"Extracted text is missing required markers: {missing}")

    dimensions: list[tuple[int, int]] = []
    for path in rendered:
        with Image.open(path) as image:
            dimensions.append(image.size)
            if image.width < 1400 or image.height < 1900:
                raise RuntimeError(f"Rendered page is too small for OCR acceptance: {path}")
    with Image.open(PNG_OUTPUT) as preview:
        preview_dimensions = preview.size

    return {
        "pdf": str(PDF_OUTPUT),
        "pdf_pages": len(reader.pages),
        "pdf_bytes": PDF_OUTPUT.stat().st_size,
        "png": str(PNG_OUTPUT),
        "png_dimensions": preview_dimensions,
        "rendered_pages": [str(path) for path in rendered],
        "rendered_dimensions": dimensions,
        "extracted_characters": len(extracted_text),
        "required_markers": required_markers,
        "synthetic_data_only": True,
    }


def main() -> None:
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    register_fonts()
    create_pdf()
    rendered = render_pdf()
    result = verify_artifacts(rendered)
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
