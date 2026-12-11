from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    HRFlowable,
    KeepTogether,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output" / "pdf"
OUT.mkdir(parents=True, exist_ok=True)

FONT_REGULAR = r"C:\Windows\Fonts\simkai.ttf"
FONT_BOLD = r"C:\Windows\Fonts\simhei.ttf"
pdfmetrics.registerFont(TTFont("Kai", FONT_REGULAR))
pdfmetrics.registerFont(TTFont("Hei", FONT_BOLD))

SOURCE_TITLE = "2026届高考模拟（二模）数学试卷（全国一卷）01+答案"
SOURCE_URL = "https://www.enxinlong.com/doc-17972090.html"

COLORS = {
    "navy": colors.HexColor("#132A46"),
    "blue": colors.HexColor("#2B6CB0"),
    "light_blue": colors.HexColor("#EAF2FB"),
    "ink": colors.HexColor("#223043"),
    "muted": colors.HexColor("#64748B"),
    "line": colors.HexColor("#CBD5E1"),
    "green": colors.HexColor("#16835B"),
    "green_bg": colors.HexColor("#EAF7F1"),
    "red": colors.HexColor("#C83D3D"),
    "red_bg": colors.HexColor("#FDEEEE"),
    "amber": colors.HexColor("#A86808"),
    "amber_bg": colors.HexColor("#FFF6DE"),
}

styles = getSampleStyleSheet()
styles.add(ParagraphStyle(name="CN", fontName="Kai", fontSize=10.5, leading=17, textColor=COLORS["ink"]))
styles.add(ParagraphStyle(name="Small", fontName="Kai", fontSize=8.5, leading=13, textColor=COLORS["muted"]))
styles.add(ParagraphStyle(name="Tiny", fontName="Kai", fontSize=7.3, leading=10.5, textColor=COLORS["muted"]))
styles.add(ParagraphStyle(name="H1CN", fontName="Hei", fontSize=22, leading=28, textColor=COLORS["navy"], alignment=TA_CENTER, spaceAfter=6))
styles.add(ParagraphStyle(name="H2CN", fontName="Hei", fontSize=14, leading=20, textColor=COLORS["navy"], spaceBefore=8, spaceAfter=8))
styles.add(ParagraphStyle(name="H3CN", fontName="Hei", fontSize=11.5, leading=17, textColor=COLORS["navy"], spaceBefore=5, spaceAfter=5))
styles.add(ParagraphStyle(name="Answer", fontName="Kai", fontSize=10.5, leading=18, textColor=COLORS["ink"], leftIndent=5*mm, rightIndent=3*mm, borderColor=COLORS["line"], borderWidth=0.6, borderPadding=7, backColor=colors.white))
styles.add(ParagraphStyle(name="Comment", fontName="Kai", fontSize=9.2, leading=14, textColor=COLORS["red"], leftIndent=5*mm, rightIndent=3*mm, borderColor=colors.HexColor("#F0B4B4"), borderWidth=0.6, borderPadding=6, backColor=COLORS["red_bg"]))
styles.add(ParagraphStyle(name="Score", fontName="Hei", fontSize=11, leading=15, textColor=COLORS["red"], alignment=TA_LEFT))
styles.add(ParagraphStyle(name="HeaderTitle", fontName="Hei", fontSize=11.5, leading=15, textColor=colors.white))
styles.add(ParagraphStyle(name="HeaderMeta", fontName="Kai", fontSize=8.5, leading=12, textColor=colors.white, alignment=TA_LEFT))


OBJECTIVE = [
    (1, "C", "C", 5, "correct", "集合运算正确。"),
    (2, "B", "A", 0, "wrong", "复数化简时实部符号错误。"),
    (3, "C", "C", 5, "correct", "向量关系判断正确。"),
    (4, "B", "B", 5, "correct", "充分必要条件判断正确。"),
    (5, "A", "C", 0, "wrong", "椭圆与双曲线位置条件混淆。"),
    (6, "D", "D", 5, "correct", "受力向量合成正确。"),
    (7, "B", "B", 5, "correct", "函数对称关系处理正确。"),
    (8, "C", "D", 0, "wrong", "函数比较时漏检验单调区间。"),
    (9, "A", "AC", 3, "partial", "漏选 C；按本次模拟卷训练口径给部分分。"),
    (10, "AC", "AC", 6, "correct", "空间关系判断正确。"),
    (11, "AB", "ABD", 2, "partial", "漏选 D；抛物线焦点弦面积最值未识别。"),
    (12, "31", "31", 5, "correct", "二项式系数计算正确。"),
    (13, "9/4", "9/4", 5, "correct", "公切线参数求解正确。"),
    (14, "550", "546", 0, "wrong", "三维测距近似计算与取整错误。"),
]

OBJECTIVE_PROMPTS = {
    1: "集合 A=[0,2]，B=[1,3]，求 A∩B。选项：A.[0,3] B.[0,1] C.[1,2] D.[2,3]。",
    2: "复数 z=(1+i)/(1-i)，求 z。选项：A.i B.-i C.1 D.-1。",
    3: "向量 a=(1,2)，b=(2,m)，若 a⊥b，求 m。选项：A.1 B.-2 C.-1 D.2。",
    4: "设 x∈R。p：x^2>4；q：x>2。判断 p 是 q 的什么条件。A.充分不必要 B.必要不充分 C.充要 D.既不充分也不必要。",
    5: "双曲线 x^2/4-y^2/5=1 的离心率为多少。A.√5/2 B.√6/2 C.3/2 D.2。",
    6: "三个力向量依次为 (3,0)、(0,4)、(-3,-4)，求合力大小。A.3 B.4 C.5 D.0。",
    7: "函数满足 f(x+2)=f(x)，且 f(1)=3，求 f(2027)。A.1 B.3 C.2027 D.无法确定。",
    8: "比较 ln2、1/2、e^(-1) 的大小。A.e^(-1)>1/2>ln2 B.1/2>ln2>e^(-1) C.ln2>e^(-1)>1/2 D.ln2>1/2>e^(-1)。",
    9: "统计判断：A.极差为0则方差为0；B.回归直线必过一个样本点；C.P(AB)=P(A)P(B)则A、B独立；D.相关越强则r越接近1。选出正确项。",
    10: "空间几何判断：A.单位正方体体对角线为√3；B.任意异面直线没有公垂线；C.一直线垂直平面内两条相交直线则垂直该平面；D.两条平行直线只能确定唯一平面。选出正确项。",
    11: "抛物线 y^2=4x：A.焦点为(1,0)；B.准线为x=-1；C.通径长为2；D.点(1,2)在抛物线上。选出正确项。",
    12: "求 (1+x)^5 展开式中除常数项外所有系数之和。",
    13: "曲线 y=x^2 在 x=x_0>0 处的切线斜率为3，求 x_0^2。",
    14: "某空间测距模型化简得到高度 h=315√3 米，取 √3≈1.732，结果保留到整数。",
}

OBJECTIVE_WORK = {
    1: "A∩B=[1,2]，选择 C。",
    2: "分子分母同乘 1+i，算得 z=-i，选择 B。",
    3: "a·b=2+2m=0，所以 m=-1，选择 C。",
    4: "q 能推出 p，但 p 不能推出 q，所以 p 是 q 的必要不充分条件，选择 B。",
    5: "c=√(4+5)=3，我误把离心率写成 c/b，选择 A。",
    6: "三个向量相加为 (0,0)，合力大小为0，选择 D。",
    7: "2027 与 1 相差 1013 个周期，所以 f(2027)=f(1)=3，选择 B。",
    8: "我估计 e^(-1) 最大，排除后选择 C。",
    9: "判断 A 正确，只选择 A。",
    10: "A、C 正确，选择 AC。",
    11: "焦点和准线正确，选择 AB。",
    12: "令 x=1，系数总和为32，减常数项1，答案31。",
    13: "导数 y'=2x，2x_0=3，所以 x_0^2=9/4。",
    14: "315×1.732≈550，所以填550。",
}

LONG_ANSWERS = [
    {
        "q": 15,
        "max": 13,
        "score": 11,
        "topic": "数列：由 S_n/n 的等差性求通项与求和",
        "answer": [
            "(1) 设 S_n/n=a_1+(n-1)d。由 S_2=6，得 a_1+d=3；由 S_6=42，得 a_1+5d=7，所以 a_1=2，d=1。",
            "故 S_n=n(n+1)，a_n=S_n-S_(n-1)=2n。",
            "(2) b_(n+1)/b_n=a_n/a_(n+2)=n/(n+2)，且 b_1=2，所以 b_n=4/[n(n+1)]。",
            "T_n=4(1-1/2+1/2-1/3+...+1/n-1/(n+1))=4(n-1)/(n+1)。",
        ],
        "comment": "第(1)问及 b_n 均正确；最后一步把 1-1/(n+1) 化简错了，正确结果为 T_n=4n/(n+1)。属于末步运算错误。",
    },
    {
        "q": 16,
        "max": 15,
        "score": 11,
        "topic": "立体几何：线面平行与二面角",
        "answer": [
            "(1) 取 PA 中点 F。由已知及中点关系可得 CE=-FB，因此 CE∥FB。又 FB 在平面 PAB 内，CE 不在平面 PAB 内，所以 CE∥平面 PAB。",
            "(2) 以 AD 中点为原点建立空间直角坐标系。取平面 PAB 的法向量 n_1=(√3,0,1)，平面 ACE 的法向量 n_2=(1,1,√3)。",
            "由 cosθ=(n_1·n_2)/(|n_1||n_2|)，计算得 sinθ=3/5。",
        ],
        "comment": "第(1)问证明链完整。第(2)问建系方向可用，但第二个法向量与坐标不匹配，导致夹角结果错误；参考结果为 sinθ=√10/5。",
    },
    {
        "q": 17,
        "max": 15,
        "score": 12,
        "topic": "概率：闯关顺序、分布列与期望",
        "answer": [
            "(1) P(胜)=1-(1-4/5)(1-3/4)(1-2/3)=59/60。",
            "(2) X∈{1,2,3}。P(X=1)=p_1；P(X=2)=(1-p_1)p_2；P(X=3)=(1-p_1)(1-p_2)。",
            "E(X)=p_1+2(1-p_1)p_2+3(1-p_1)(1-p_2)。",
            "(3) 因为 p_2>p_3，为了使期望更小，应该先派丙，再派乙。",
        ],
        "comment": "前两问正确。第(3)问结论反向：首次失败后应优先安排成功率较高的乙，才能减少继续派第三人的概率；且需写出两种顺序期望之差。",
    },
    {
        "q": 18,
        "max": 17,
        "score": 8,
        "topic": "函数与导数：切线、恒成立与零点",
        "answer": [
            "(1) f(0)=1，f'(x)=e^x-ax，f'(0)=1，所以切线为 y=x+1。",
            "(2) 原不等式化为 e^x>a·x^2+x+1。利用 e^x≥1+x+x^2/2，得 a<1/2。",
            "(3) 没有完成。",
        ],
        "comment": "切线正确。第(2)问识别了指数函数展开方向，但没有处理临界值能否取到，结论边界错误；第(3)问空缺。",
    },
    {
        "q": 19,
        "max": 17,
        "score": 4,
        "topic": "解析几何：椭圆方程、定点与定值",
        "answer": [
            "(1) 由焦距为 2，取 c=1，且 a^2-b^2=1。代入点 P 后，我得到 a^2=4，b^2=3，所以 C: x^2/4+y^2/3=1。",
            "(2) 设直线 l:y=kx+m，与椭圆联立。后续计算太长，未完成。",
        ],
        "comment": "只写出了 c 和 a、b 的基本关系，代点计算未经核对，椭圆方程错误；定点与定值两部分均未完成。",
    },
]

LONG_PROMPTS = {
    15: "已知 S_n 为数列 {a_n} 的前 n 项和，S_2=6，S_6=42，且 {S_n/n} 为等差数列。(1)求 a_n；(2)数列 {b_n} 满足 b_1=2，b_(n+1)/b_n=a_n/a_(n+2)，求前 n 项和 T_n。",
    16: "四棱锥 P-ABCD 中，平面 PAD⊥底面 ABCD，ABCD 为直角梯形，给定 AD=PA=PD=4、AB=BC=2，E 为 PD 中点。(1)证明 CE∥平面PAB；(2)求平面ACE与平面PAB所成二面角的正弦值。",
    17: "甲、乙、丙独立闯关，成功率分别为 p_1、p_2、p_3，依次派出，成功即停止。(1)p_1=4/5、p_2=3/4、p_3=2/3时求胜率；(2)写出派出人数X的分布列及期望；(3)若1>p_1>p_2>p_3且甲固定第一，比较乙、丙的顺序。",
    18: "f(x)=e^x-(a/2)x^2。(1)求 x=0 处切线；(2)若相关不等式在正半轴恒成立，求 a 的范围；(3)对 g(x)=f'(x)-b sinx 的零点条件证明参数不等式。",
    19: "椭圆 C:x^2/a^2+y^2/b^2=1(a>b>0) 的焦距及过定点条件已知。(1)求椭圆方程；(2)研究过焦点相关直线的定点与距离差定值。",
}


def p(text, style="CN"):
    return Paragraph(text.replace("&", "&amp;"), styles[style])


def header_footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(COLORS["line"])
    canvas.setLineWidth(0.5)
    canvas.line(18*mm, A4[1]-15*mm, A4[0]-18*mm, A4[1]-15*mm)
    canvas.setFont("Kai", 8)
    canvas.setFillColor(COLORS["muted"])
    canvas.drawString(18*mm, A4[1]-11*mm, "高三数学阶段0.5测试材料 · 虚拟学生答卷")
    canvas.drawRightString(A4[0]-18*mm, 10*mm, f"第 {doc.page} 页")
    canvas.drawString(18*mm, 10*mm, "仅用于产品识别与批改测试，不代表真实考生或官方评分")
    canvas.restoreState()


def make_doc(path):
    doc = BaseDocTemplate(str(path), pagesize=A4, leftMargin=18*mm, rightMargin=18*mm, topMargin=20*mm, bottomMargin=18*mm, title="2026全国一卷数学模拟卷测试答卷", author="AI教育项目测试")
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="normal")
    doc.addPageTemplates([PageTemplate(id="main", frames=[frame], onPage=header_footer)])
    return doc


def cover_story(graded):
    title = "批改版" if graded else "学生作答版（未批改）"
    story = [Spacer(1, 10*mm), p("2026 全国一卷高考数学模拟卷", "H1CN"), p(title, "H1CN"), Spacer(1, 4*mm)]
    meta = [
        [p("样本身份", "Small"), p("去标识化合成测试样本", "CN"), p("用途", "Small"), p("OCR与批改链路测试", "CN")],
        [p("考试时长", "Small"), p("120分钟", "CN"), p("满分", "Small"), p("150分", "CN")],
        [p("适用上下文", "Small"), p("高三 / 普通高考 / 数学 / 河南", "CN"), p("卷型", "Small"), p("2026 / 全国一卷模拟", "CN")],
    ]
    table = Table(meta, colWidths=[24*mm, 54*mm, 25*mm, 59*mm])
    table.setStyle(TableStyle([
        ("GRID", (0,0), (-1,-1), 0.6, COLORS["line"]),
        ("BACKGROUND", (0,0), (0,-1), COLORS["light_blue"]),
        ("BACKGROUND", (2,0), (2,-1), COLORS["light_blue"]),
        ("VALIGN", (0,0), (-1,-1), "MIDDLE"),
        ("LEFTPADDING", (0,0), (-1,-1), 7), ("RIGHTPADDING", (0,0), (-1,-1), 7),
        ("TOPPADDING", (0,0), (-1,-1), 7), ("BOTTOMPADDING", (0,0), (-1,-1), 7),
    ]))
    story += [table, Spacer(1, 7*mm)]
    if graded:
        score_box = Table([[p("训练评分", "Small"), Paragraph("92 / 150", styles["H1CN"]), p("61.3%", "Score")]], colWidths=[35*mm, 75*mm, 40*mm])
        score_box.setStyle(TableStyle([("BOX",(0,0),(-1,-1),1.2,COLORS["red"]),("BACKGROUND",(0,0),(-1,-1),COLORS["red_bg"]),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("ALIGN",(1,0),(-1,-1),"CENTER"),("TOPPADDING",(0,0),(-1,-1),12),("BOTTOMPADDING",(0,0),(-1,-1),12)]))
        story += [score_box, Spacer(1, 6*mm), p("评分性质：依据所选模拟卷公开答案及本次测试用训练评分口径批改，不是河南高考官方评分细则。", "Small")]
    else:
        story += [Table([[p("作答状态", "Small"), p("已完成，包含故意设置的错误、漏选和未完成步骤", "CN")]], colWidths=[35*mm, 127*mm], style=TableStyle([("BOX",(0,0),(-1,-1),0.8,COLORS["blue"]),("BACKGROUND",(0,0),(-1,-1),COLORS["light_blue"]),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("TOPPADDING",(0,0),(-1,-1),10),("BOTTOMPADDING",(0,0),(-1,-1),10)])), Spacer(1, 6*mm)]
    story += [p("试卷来源", "H2CN"), p(SOURCE_TITLE, "CN"), p(SOURCE_URL, "Small"), p("访问与制作日期：2026-08-10。答卷只保留来源、题号和学生作答，不重新收录第三方完整题面。", "Small"), Spacer(1, 5*mm), HRFlowable(width="100%", color=COLORS["line"]), Spacer(1, 5*mm)]
    story += [p("测试设计", "H2CN"), p("这是一份合成的虚拟学生答卷：基础知识有一定掌握，但存在复数符号、函数区间、空间向量计算、概率排序、导数边界和解析几何综合等问题。它用于验证 OCR、逐题识别、证据绑定、评分与知识点诊断。", "CN")]
    return story


def question_header(q, qtype, max_score):
    table = Table([[p(f"第 {q} 题", "HeaderTitle"), p(qtype, "HeaderMeta"), p(f"满分 {max_score} 分", "HeaderMeta")]], colWidths=[78*mm, 48*mm, 36*mm])
    table.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,-1),COLORS["navy"]),("TEXTCOLOR",(0,0),(-1,-1),colors.white),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("ALIGN",(1,0),(-1,-1),"RIGHT"),("LEFTPADDING",(0,0),(-1,-1),8),("RIGHTPADDING",(0,0),(-1,-1),8),("TOPPADDING",(0,0),(-1,-1),4),("BOTTOMPADDING",(0,0),(-1,-1),4)]))
    return table


def objective_story(graded):
    story = [PageBreak(), p("第一部分 选择与填空", "H2CN"), p("题目采用 OCR 友好的等价摘要，保持所选模拟卷的题号、题型与知识点结构，不是第三方原卷全文复刻。", "Small")]
    for q, answer, ref, score, state, comment in OBJECTIVE:
        qtype = "单项选择" if q <= 8 else ("多项选择" if q <= 11 else "填空")
        max_score = 5 if q <= 8 or q >= 12 else 6
        elements = [
            question_header(q, qtype, max_score),
            p(f"题目：{OBJECTIVE_PROMPTS[q]}", "CN"),
            p(f"学生作答：{OBJECTIVE_WORK[q]}", "Answer"),
        ]
        if graded:
            mark = "正确" if state == "correct" else ("部分正确" if state == "partial" else "错误")
            elements += [p(f"教师批改：{mark}。参考答案：{ref}。{comment}", "Comment"), p(f"本题得分：{score} / {max_score}", "Score")]
        elements.append(Spacer(1, 4*mm))
        story.append(KeepTogether(elements))
    if graded:
        story += [p("选择与填空小计：46 / 73。第9、11题部分分仅为本套模拟卷测试口径，不能外推为河南高考正式多选题给分规则。", "Comment")]
    return story


def long_answer_story(graded):
    story = [PageBreak(), p("第二部分 解答题作答", "H2CN")]
    for item in LONG_ANSWERS:
        elements = [question_header(item["q"], "解答题", item["max"]), p(f"题目：{LONG_PROMPTS[item['q']]}", "CN"), p(f"知识主题：{item['topic']}", "Small")]
        for line in item["answer"]:
            elements.append(p(f"学生作答：{line}" if line == item["answer"][0] else line, "Answer"))
            elements.append(Spacer(1, 1.5*mm))
        if graded:
            elements += [p(f"训练得分：{item['score']} / {item['max']}", "Score"), Spacer(1, 1*mm), p(f"批注：{item['comment']}", "Comment")]
        elements.append(Spacer(1, 4*mm))
        story.append(KeepTogether(elements))
    if graded:
        story += [p("解答题小计：46 / 77。", "Comment")]
    return story


def diagnosis_story():
    story = [p("批改汇总与知识诊断", "H2CN")]
    score_rows = [
        [p("部分", "Small"), p("得分", "Small"), p("满分", "Small"), p("表现", "Small")],
        [p("单项选择", "CN"), p("25", "CN"), p("40", "CN"), p("基础概念尚可，复数与函数比较有误", "Small")],
        [p("多项选择", "CN"), p("11", "CN"), p("18", "CN"), p("主要问题是漏选和结论验证不全", "Small")],
        [p("填空", "CN"), p("10", "CN"), p("15", "CN"), p("参数题正确，空间测距近似错误", "Small")],
        [p("解答题", "CN"), p("46", "CN"), p("77", "CN"), p("开头能做，综合推导、边界与收尾较弱", "Small")],
        [p("总分", "CN"), p("92", "CN"), p("150", "CN"), p("61.3%", "CN")],
    ]
    table = Table(score_rows, colWidths=[32*mm, 22*mm, 22*mm, 86*mm])
    table.setStyle(TableStyle([("GRID",(0,0),(-1,-1),0.6,COLORS["line"]),("BACKGROUND",(0,0),(-1,0),COLORS["navy"]),("TEXTCOLOR",(0,0),(-1,0),colors.white),("BACKGROUND",(0,-1),(-1,-1),COLORS["light_blue"]),("VALIGN",(0,0),(-1,-1),"MIDDLE"),("ALIGN",(1,1),(2,-1),"CENTER"),("TOPPADDING",(0,0),(-1,-1),7),("BOTTOMPADDING",(0,0),(-1,-1),7)]))
    story += [table, Spacer(1, 6*mm)]
    findings = [
        ("相对稳定", "集合、向量基础、充分必要条件、数列通项、概率基本分布。"),
        ("优先补弱", "函数单调区间、复数符号、空间法向量、解析几何综合。"),
        ("过程习惯", "关键中间量需回代；分类讨论要穷尽；临界值必须单独检验；最终结论要回扣题设。"),
        ("错误类型", "概念性错误 2 处、漏选 2 处、运算或边界错误 4 处、未完成 2 题。"),
    ]
    for label, text in findings:
        story.append(KeepTogether([p(label, "H3CN"), p(text, "CN"), Spacer(1, 2*mm)]))
    story += [Spacer(1, 4*mm), p("重要边界", "H2CN"), p("本文件是产品测试用合成答卷。参考答案来自所选第三方模拟卷公开页面，主观题分值为训练性评分；没有使用、声称或推断河南省2026年高考内部评分细则。", "Comment")]
    return story


def build(path, graded):
    doc = make_doc(path)
    story = cover_story(graded)
    story += objective_story(graded)
    story += long_answer_story(graded)
    if graded:
        story += [PageBreak()]
        story += diagnosis_story()
    doc.build(story)


if __name__ == "__main__":
    ungraded = OUT / "2026全国一卷数学模拟卷_测试答卷_未批改.pdf"
    graded = OUT / "2026全国一卷数学模拟卷_测试答卷_批改版.pdf"
    build(ungraded, False)
    build(graded, True)
    print(ungraded)
    print(graded)
