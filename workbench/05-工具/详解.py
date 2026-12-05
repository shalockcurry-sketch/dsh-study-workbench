#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""通用「详细解析」排版器（所有科目通用）。

把 Markdown 题目/解析排成一张自包含的 HTML：
  - 题干、每个选项、答案、每个解题步骤、易错点各自独立成段/成卡；
  - 有原图就嵌入原图；没有原图时自动生成「解题路径图」；
  - 自动识别 A/B/C/D 选项与答案，正确项单独高亮；
  - 公式用 matplotlib.mathtext 转成内嵌 SVG，离线也能看；
  - 不依赖任何科目专用字段，适用于数学、英语、专业课、力学等。

用法：
  python 详解.py "05-工具\题库.md"
  python 详解.py "06-笔记\详解源\高数-极限.md" --out "06-笔记\详解\高数-极限.html"
  python 详解.py "05-工具\计算题.md" --title "计算题详解" --subject "专业课"

输入格式（推荐，全部可选）：
  # 科目 / 试卷标题
  ## 题 1：标题
  ### 题干
  ...
  ### 选项
  - A. ...
  - B. ...
  ### 答案
  B
  ### 解题步骤
  1. ...
  2. ...
  ### 图示
  ![图注](相对路径.png)
  ### 易错
  ...
  ### 考点
  ...

也兼容工作台已有的 `**1.** ...` + `<details>` 题库格式，以及
`## 题 1（第 2 章 · 8 分钟）...` + `<details>` 计算题格式。
"""

from __future__ import annotations

import argparse
import base64
import html
import io
import json
import mimetypes
import os
import re
import sys
import textwrap
import warnings
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterable

WORKBENCH_ROOT = Path(os.environ.get("STUDY_WORKBENCH_ROOT") or os.environ.get("CONTROL_WORKBENCH_ROOT") or os.environ.get("STUDY_WORKBENCH") or Path(__file__).resolve().parents[1])
DEFAULT_OUT_DIR = WORKBENCH_ROOT / "06-笔记" / "详解"
SOURCE_DIR = WORKBENCH_ROOT / "06-笔记" / "详解源"
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_FORMULA_CHARS = 900

CIRCLED = "①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳"
CIRCLED_MAP = {ch: str(i + 1) for i, ch in enumerate(CIRCLED)}

OPTION_RE = re.compile(r"^\s*(?:[-*+]\s*)?([A-Ha-h])\s*[.、)]\s*(.*)$")
NUM_STEP_RE = re.compile(r"^\s*(?:第\s*)?(\d+)\s*[.、)]\s*(.*)$")
CIRCLED_STEP_RE = re.compile(r"^\s*([①-⑳])\s*(.*)$")
IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+[\"']([^\"']*)[\"'])?\)")
HTML_IMAGE_RE = re.compile(r"<img\b[^>]*src=[\"']([^\"']+)[\"'][^>]*>", re.I)
FORMULA_RE = re.compile(
    r"(\$\$.*?\$\$|\\\[.*?\\\]|\\\(.*?\\\)|\$[^$\n]+?\$)",
    re.S,
)
HEADING_RE = re.compile(r"^(#{1,6})\s+(.+?)\s*$")
BULLET_RE = re.compile(r"^\s*[-*+]\s+")
ORDERED_RE = re.compile(r"^\s*\d+[.、)]\s+")
CJK_RE = re.compile(r"[\u3400-\u9fff]")


# ---------------------------------------------------------------------------
# 数据结构
# ---------------------------------------------------------------------------


@dataclass
class Option:
    key: str
    text: str
    correct: bool = False


@dataclass
class Step:
    title: str = ""
    body: str = ""


@dataclass
class Figure:
    src: str
    alt: str = ""
    caption: str = ""
    data_uri: str = ""


@dataclass
class Question:
    number: int
    title: str
    stem: str = ""
    options: list[Option] = field(default_factory=list)
    answer: str = ""
    steps: list[Step] = field(default_factory=list)
    figures: list[Figure] = field(default_factory=list)
    pitfalls: list[str] = field(default_factory=list)
    tags: list[str] = field(default_factory=list)
    chapter: str = ""
    correct_key: str = ""


@dataclass
class Document:
    title: str
    subject: str = ""
    source_path: Path | None = None
    questions: list[Question] = field(default_factory=list)
    notes: str = ""


# ---------------------------------------------------------------------------
# 小工具
# ---------------------------------------------------------------------------


def esc(value: object) -> str:
    return html.escape(str(value or ""), quote=True)


def collapse_ws(text: str) -> str:
    return re.sub(r"\s+", " ", str(text or "")).strip()


def safe_filename(name: str, fallback: str = "详解") -> str:
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "-", str(name or "")).strip(" .-")
    name = re.sub(r"\s+", " ", name)
    if not name:
        name = fallback
    return name[:80]


def strip_markdown(text: str) -> str:
    """只用于路径图/标题的纯文本摘要，不用于正文渲染。"""
    value = str(text or "")
    value = re.sub(r"<details\b[^>]*>.*?</details>", " ", value, flags=re.I | re.S)
    value = re.sub(r"<[^>]+>", " ", value)
    value = IMAGE_RE.sub(" ", value)
    value = re.sub(r"\$\$.*?\$\$|\\\[.*?\\\]|\\\(.*?\\\)|\$[^$\n]+?\$", " [公式] ", value, flags=re.S)
    value = re.sub(r"`([^`]*)`", r"\1", value)
    value = re.sub(r"\*\*([^*]*)\*\*", r"\1", value)
    value = re.sub(r"\*([^*]*)\*", r"\1", value)
    value = re.sub(r"^\s{0,3}#{1,6}\s*", "", value, flags=re.M)
    value = re.sub(r"^\s*[-*+]\s+", "", value, flags=re.M)
    value = re.sub(r"^\s*\d+[.、)]\s+", "", value, flags=re.M)
    value = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", value)
    value = value.replace("|", " ").replace(">", " ")
    return collapse_ws(value)


def short_text(text: str, limit: int = 56) -> str:
    value = strip_markdown(text)
    value = re.sub(r"\s*\[公式\]\s*", " ", value)
    value = collapse_ws(value)
    if len(value) <= limit:
        return value
    return value[: limit - 1].rstrip("，。；;、 ") + "…"


def split_sentences(text: str) -> list[str]:
    value = collapse_ws(text)
    if not value:
        return []
    parts = re.split(r"(?<=[。！？!?；;])\s*", value)
    return [p.strip() for p in parts if p.strip()]


def readable_math(text: str) -> str:
    """把路径图里的 LaTeX 压成可读短文本；只用于 SVG，不改答案本身。"""
    value = str(text or "")
    replacements = {
        r"\zeta": "ζ", r"\omega_n": "ωn", r"\omega_d": "ωd", r"\omega": "ω",
        r"\sigma": "σ", r"\Delta": "Δ", r"\delta": "δ", r"\theta": "θ",
        r"\alpha": "α", r"\beta": "β", r"\mu": "μ", r"\rho": "ρ",
        r"\lambda": "λ", r"\varphi": "φ", r"\Omega": "Ω", r"\pi": "π",
        r"\ln": "ln", r"\approx": "≈",
        r"\Rightarrow": "⇒", r"\rightarrow": "→", r"\times": "×", r"\cdot": "·",
        r"\le": "≤", r"\ge": "≥", r"\ne": "≠", r"\pm": "±", r"\infty": "∞",
    }
    for key, symbol in replacements.items():
        value = value.replace(key, symbol)
    value = value.replace(r"\dfrac", r"\frac").replace(r"\tfrac", r"\frac")
    value = re.sub(r"\\frac\{([^{}]+)\}\{([^{}]+)\}", r"(\1)/(\2)", value)
    value = re.sub(r"\\sqrt\{([^{}]+)\}", r"√(\1)", value)
    value = re.sub(r"\\(?:left|right|,|;|!|quad|qquad)", " ", value)
    value = re.sub(r"\\[a-zA-Z]+", "", value)
    value = value.replace("{", "").replace("}", "").replace("$", "")
    return re.sub(r"\s+", " ", value).strip()


def summarize_step_results(steps: list[Step]) -> str:
    """多问计算题没有单独「答案」时，把每一步的关键结果收成一张结果清单。"""
    rows: list[str] = []
    for step in steps:
        text = (step.body or step.title or "").strip()
        if not text:
            continue
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        # 表格通常只是数据，不作为“最终结果”；优先找带等号/箭头的结论行。
        hits = [line for line in lines if re.search(r"[=＝]|→|⇒|所以|因此|故", line)]
        if not hits:
            continue
        line = hits[-1]
        math = re.match(r"^\s*(\$\$|\\\[)(.*?)(\$\$|\\\])\s*$", line, flags=re.S)
        if math:
            line = f"${math.group(2).strip()}$"
        else:
            line = re.sub(
                r"`([^`]+)`",
                lambda m: f"${m.group(1)}$" if re.search(r"[=≈√ζωσπ<>]", m.group(1)) and "%" not in m.group(1) else m.group(1),
                line,
            )
        line = re.sub(r"^\s*[-*+]\s+", "", line).strip()
        if len(line) > 220:
            sentences = split_sentences(line)
            line = sentences[-1] if sentences else line[:220]
        rows.append(f"{len(rows) + 1}. {line}")
    return "\n".join(rows)


def clean_section_text(text: str) -> str:
    """去掉旧题库里用来分隔题目的水平线，避免跑进题干/答案。"""
    value = str(text or "").replace("\r\n", "\n")
    value = re.sub(r"(?m)^\s*---+\s*$", "", value)
    return re.sub(r"\n{3,}", "\n\n", value).strip()



def infer_title_from_text(text: str) -> str:
    for line in str(text or "").splitlines():
        line = line.strip()
        if not line or line.startswith("---"):
            continue
        if line.startswith("#"):
            return re.sub(r"^#+\s*", "", line).strip()
        if line.startswith(">"):
            continue
        return short_text(line, 60)
    return "详细解析"


# ---------------------------------------------------------------------------
# 解析：元信息、题目块、选项、答案、步骤、图片
# ---------------------------------------------------------------------------


def extract_meta(lines: list[str]) -> tuple[str, str, str]:
    """返回 (title, subject, notes)。"""
    title = ""
    subject = ""
    notes = ""
    i = 0
    if lines and lines[0].strip() == "---":
        i = 1
        while i < len(lines) and lines[i].strip() != "---":
            m = re.match(r"^\s*([A-Za-z_\u4e00-\u9fff]+)\s*[:：]\s*(.*)$", lines[i])
            if m:
                key = m.group(1).strip().lower()
                val = m.group(2).strip()
                if key in {"title", "标题"}:
                    title = val
                elif key in {"subject", "科目"}:
                    subject = val
                elif key in {"note", "notes", "说明"}:
                    notes = val
            i += 1
        i += 1
    for line in lines[i:]:
        raw = line.strip()
        if not raw:
            continue
        if raw.startswith("# "):
            if not title:
                title = re.sub(r"^#\s*", "", raw).strip()
            continue
        m = re.match(r"^>\s*(科目|subject|学科)\s*[:：]\s*(.+)$", raw, re.I)
        if m:
            subject = subject or m.group(2).strip()
            continue
        m = re.match(r"^>\s*(标题|title)\s*[:：]\s*(.+)$", raw, re.I)
        if m:
            title = title or m.group(2).strip()
            continue
        # 第一个非标题正文不当作标题，避免把使用说明当标题。
        if title:
            break
    return title.strip(), subject.strip(), notes.strip()


def split_details(text: str) -> tuple[str, list[tuple[str, str]]]:
    pattern = re.compile(r"<details\b[^>]*>\s*<summary>(.*?)</summary>(.*?)</details>", re.I | re.S)
    details = [(collapse_ws(m.group(1)), m.group(2).strip()) for m in pattern.finditer(text)]
    pre = pattern.sub("\n", text)
    return pre, details


def parse_options(text: str) -> tuple[list[Option], str]:
    """从题干中提取 A/B/C/D；返回选项和去掉选项后的题干。"""
    lines = str(text or "").replace("\r\n", "\n").split("\n")
    options: list[Option] = []
    kept: list[str] = []
    current: Option | None = None
    option_seen = False

    def flush() -> None:
        nonlocal current
        if current is not None:
            current.text = current.text.strip()
            if current.text:
                options.append(current)
            current = None

    for raw in lines:
        line = raw.rstrip()
        if re.match(r"^\s*---+\s*$", line):
            continue
        m = OPTION_RE.match(line)
        if m:
            flush()
            option_seen = True
            current = Option(key=m.group(1).upper(), text=m.group(2).strip())
            continue
        if current is not None:
            # 选项续行：空行结束；明显的标题/答案/图片也结束。
            if not line.strip():
                flush()
                kept.append("")
                continue
            if re.match(r"^\s*(#{1,6}\s|<details|</details>|\*\*易错\*\*|\*\*答案\*\*)", line):
                flush()
                kept.append(line)
                continue
            # 只有缩进或不像新段落的短行才并入选项，避免吞掉后面的题干。
            if line.startswith((" ", "\t")) or (not option_seen) or len(line.strip()) < 80:
                current.text = (current.text + " " + line.strip()).strip()
                continue
            flush()
        kept.append(line)
    flush()

    # 单行内联选项：A. ... B. ... C. ... D. ...
    if not options:
        joined = " ".join(line.strip() for line in kept if line.strip())
        inline = re.findall(r"(?:^|\s)([A-H])[.、)]\s*([^A-H]+?)(?=\s+[A-H][.、)]|$)", joined)
        if len(inline) >= 2:
            options = [Option(key=k.upper(), text=v.strip()) for k, v in inline]
            kept = [line for line in kept if not OPTION_RE.match(line)]

    stem = "\n".join(kept).strip()
    stem = re.sub(r"\n{3,}", "\n\n", stem)
    return options, stem


def _segment_unstructured_steps(text: str) -> list[Step]:
    """没有 1./2. 编号时，按段落/表格/公式把解析拆成可读的步骤卡。"""
    blocks = [block.strip() for block in re.split(r"\n\s*\n", str(text or "").strip()) if block.strip()]
    steps: list[Step] = []
    for block in blocks:
        if re.match(r"^\s*\*\*(答案|结论)\*\*", block):
            continue
        lines = [line for line in block.splitlines() if line.strip()]
        if not lines:
            continue
        is_table = len(lines) >= 2 and all(re.match(r"^\s*\|.*\|\s*$", line) for line in lines[:2])
        is_list = all(re.match(r"^\s*[-*+]\s+", line) for line in lines)
        is_math = bool(re.match(r"^\s*(\$\$|\\\[)", lines[0])) and len(lines) <= 3
        if steps and (is_table or is_list or is_math):
            steps[-1].body = (steps[-1].body + "\n\n" + block).strip()
            continue
        title = ""
        body = block
        if len(lines) > 1 and len(lines[0].strip()) <= 70 and not re.match(r"^\s*(\$\$|\\\[|\||[-*+]\s)", lines[0]):
            title = lines[0].strip()
            body = "\n".join(lines[1:]).strip()
        steps.append(Step(title=title, body=body))

    # 步骤太多会失去“路径图”的可读性；保留前 7 步，其余合并成“继续推导”。
    if len(steps) > 8:
        head = steps[:7]
        tail = steps[7:]
        merged = "\n\n".join(((step.title + "\n") if step.title else "") + step.body for step in tail).strip()
        head.append(Step(title="继续推导", body=merged))
        steps = head
    return steps


def parse_steps(text: str) -> tuple[str, list[Step]]:
    """把「1. ... 2. ...」拆成独立步骤；返回 (前置答案, 步骤)。"""
    raw_lines = str(text or "").replace("\r\n", "\n").split("\n")
    # 先剔除易错段，避免被当成步骤续行。
    lines: list[str] = []
    pitfalls: list[str] = []
    for line in raw_lines:
        m = re.match(r"^\s*\*\*易错\*\*\s*[：:]\s*(.*)$", line)
        if m:
            if m.group(1).strip():
                pitfalls.append(m.group(1).strip())
            continue
        if re.match(r"^\s*###?\s*易错", line):
            continue
        lines.append(line)

    starts: list[tuple[int, str, str]] = []
    for idx, line in enumerate(lines):
        m = NUM_STEP_RE.match(line)
        if m:
            starts.append((idx, m.group(1), m.group(2).strip()))
            continue
        m = CIRCLED_STEP_RE.match(line)
        if m:
            starts.append((idx, CIRCLED_MAP.get(m.group(1), m.group(1)), m.group(2).strip()))
    cleaned = "\n".join(lines).strip()
    if not starts:
        # 旧版计算题的“答案与步骤”常用段落 + 表格 + 公式，没有编号；
        # 只要有结构就拆段，避免整段塞进一个答案框。
        has_structure = bool(
            "$$" in cleaned
            or "\\[" in cleaned
            or re.search(r"^\s*\|.*\|\s*$", cleaned, re.M)
            or len(re.split(r"\n\s*\n", cleaned)) >= 2
        )
        if has_structure:
            return "", _segment_unstructured_steps(cleaned)
        return cleaned, []

    before = "\n".join(lines[: starts[0][0]]).strip()
    steps: list[Step] = []
    for n, (start, _num, first) in enumerate(starts):
        end = starts[n + 1][0] if n + 1 < len(starts) else len(lines)
        body_lines = [first] + lines[start + 1 : end]
        body = "\n".join(body_lines).strip()
        if not body:
            continue
        # 第一行作为步骤标题，其余作为展开；只有一行时标题就是全部。
        first_line = body.splitlines()[0].strip()
        rest = "\n".join(body.splitlines()[1:]).strip()
        if rest:
            steps.append(Step(title=first_line, body=rest))
        else:
            steps.append(Step(title="", body=first_line))
    return before, steps


def extract_pitfalls(text: str) -> list[str]:
    values: list[str] = []
    for m in re.finditer(r"^\s*\*\*易错\*\*\s*[：:]\s*(.+)$", str(text or ""), re.M):
        values.append(m.group(1).strip())
    return values


def parse_figures(text: str, source_path: Path | None) -> list[Figure]:
    figures: list[Figure] = []
    seen: set[str] = set()

    def add(src: str, alt: str, caption: str = "") -> None:
        src = (src or "").strip()
        if not src or src in seen:
            return
        seen.add(src)
        figures.append(
            Figure(
                src=src,
                alt=collapse_ws(alt),
                caption=collapse_ws(caption),
                data_uri=image_to_data_uri(src, source_path),
            )
        )

    for m in IMAGE_RE.finditer(str(text or "")):
        add(m.group(2), m.group(1), m.group(3) or "")
    for m in HTML_IMAGE_RE.finditer(str(text or "")):
        add(m.group(1), "", "")
    return figures


def image_to_data_uri(src: str, source_path: Path | None) -> str:
    if re.match(r"^(https?:|data:)", src, re.I):
        return src
    candidates: list[Path] = []
    raw = Path(src)
    if raw.is_absolute():
        candidates.append(raw)
    else:
        if source_path:
            candidates.append(source_path.parent / raw)
        candidates.append(WORKBENCH_ROOT / raw)
        candidates.append(Path.cwd() / raw)
    for path in candidates:
        try:
            if not path.is_file():
                continue
            size = path.stat().st_size
            if size > MAX_IMAGE_BYTES:
                return ""
            mime = mimetypes.guess_type(str(path))[0] or "image/png"
            data = base64.b64encode(path.read_bytes()).decode("ascii")
            return f"data:{mime};base64,{data}"
        except OSError:
            continue
    return ""


def remove_images(text: str) -> str:
    value = IMAGE_RE.sub("", str(text or ""))
    value = HTML_IMAGE_RE.sub("", value)
    return re.sub(r"\n{3,}", "\n\n", value).strip()


def extract_tags(title: str, chapter: str = "") -> tuple[str, list[str]]:
    tags: list[str] = []
    clean_title = title.strip()

    def take_parenthetical(value: str) -> tuple[str, list[str]]:
        """提取标题里的「（第 2 章 · 8 分钟）」这类标签。"""
        value = value.strip()
        # 先处理“题 1（...）标题”这种中间括号。
        m = re.match(r"^(?:题|第)\s*\d+\s*(?:题)?\s*[（(]([^（）()]{2,80})[）)]\s*(.*)$", value)
        if m:
            inside = m.group(1).strip()
            rest = m.group(2).strip()
            parts = [p.strip() for p in re.split(r"[·,，、;；/|]", inside) if p.strip()]
            if parts and all(len(p) <= 24 for p in parts):
                return rest, parts
        # 再处理普通末尾括号：标题（标签）。
        m = re.search(r"[（(]([^（）()]{2,80})[）)]\s*$", value)
        if m:
            inside = m.group(1).strip()
            parts = [p.strip() for p in re.split(r"[·,，、;；/|]", inside) if p.strip()]
            if parts and all(len(p) <= 24 for p in parts):
                return value[: m.start()].strip(), parts
        return value, []

    clean_title, found = take_parenthetical(clean_title)
    tags.extend(found)

    if chapter and chapter not in tags:
        chapter = re.sub(r"\s*[（(]\s*\d+\s*题\s*[）)]\s*$", "", chapter).strip()
        if chapter:
            tags.insert(0, chapter)
    # 去掉“题 1：”“第 1 题”等前缀，保留可读标题。
    clean_title = re.sub(r"^(?:题|第)\s*\d+\s*(?:题)?\s*[：:.、\-—]?\s*", "", clean_title).strip()
    return clean_title or title.strip(), list(dict.fromkeys(tags))


def split_h3_sections(text: str) -> dict[str, str]:
    lines = str(text or "").replace("\r\n", "\n").split("\n")
    sections: dict[str, list[str]] = {}
    current = ""
    for line in lines:
        m = re.match(r"^###\s+(.+?)\s*$", line)
        if m:
            current = collapse_ws(m.group(1))
            sections.setdefault(current, [])
            continue
        if current:
            sections[current].append(line)
    return {k: "\n".join(v).strip() for k, v in sections.items()}


def section_value(sections: dict[str, str], names: Iterable[str]) -> str:
    for key, value in sections.items():
        normalized = re.sub(r"\s+", "", key)
        if any(name in normalized for name in names):
            return value
    return ""


def parse_question_body(
    title: str,
    body: str,
    chapter: str,
    number: int,
    source_path: Path | None,
) -> Question:
    pre, details = split_details(body)
    pre = clean_section_text(pre)
    detail_text = clean_section_text("\n\n".join(item[1] for item in details))
    sections = split_h3_sections(pre)

    stem = ""
    options: list[Option] = []
    answer = ""
    steps: list[Step] = []
    figures: list[Figure] = []
    pitfalls: list[str] = []
    title, tags = extract_tags(title, chapter)

    # 1) 推荐格式：### 题干 / ### 选项 / ### 答案 / ### 解题步骤
    if sections:
        stem = section_value(sections, ("题干", "题目", "问题"))
        option_text = section_value(sections, ("选项", "选项分析"))
        answer_text = section_value(sections, ("答案", "结论", "答案与解析"))
        step_text = section_value(sections, ("解题步骤", "解析", "步骤", "过程", "推导"))
        figure_text = section_value(sections, ("图示", "插图", "图"))
        pitfall_text = section_value(sections, ("易错", "陷阱", "注意"))
        tag_text = section_value(sections, ("考点", "知识点", "标签"))
        if option_text:
            options, _ = parse_options(option_text)
        if answer_text:
            answer = answer_text
        if step_text:
            before, steps = parse_steps(step_text)
            if before and not answer:
                answer = before
        if figure_text:
            figures.extend(parse_figures(figure_text, source_path))
        if pitfall_text:
            pitfalls.extend(
                re.sub(r"^\s*[-*+]\s*", "", line).strip()
                for line in pitfall_text.splitlines()
                if line.strip()
            )
        if tag_text:
            raw_tags = re.split(r"[\n,，、;；|]+", tag_text)
            tags_extra = [
                re.sub(r"^\s*[-*+]\s*", "", part).strip()
                for part in raw_tags
                if re.sub(r"^\s*[-*+]\s*", "", part).strip()
            ]
            tags.extend(tags_extra)

    # 2) 兼容旧格式：选项在题干里，答案在 <details> 里
    if not stem:
        stem = pre
    if not options:
        options, stem = parse_options(stem or pre)
    if not answer and not steps and detail_text:
        # 先抽易错，再从剩余内容拆步骤。
        detail_pitfalls = extract_pitfalls(detail_text)
        if detail_pitfalls:
            pitfalls.extend(detail_pitfalls)
        cleaned = re.sub(r"^\s*\*\*易错\*\*\s*[：:].*$", "", detail_text, flags=re.M).strip()
        answer, steps = parse_steps(cleaned)
        if not answer and steps:
            answer = ""

    # 3) 从全文中补图片；正文里的图片不重复显示为文字。
    if not figures:
        figures = parse_figures(body, source_path)
    stem = remove_images(stem)
    answer = remove_images(answer)
    stem = clean_section_text(stem)
    answer = clean_section_text(answer)

    # 旧题库把题干写在 **1.** 后面，标题本身就是题干；不要让它只剩一个空题干框。
    if not stem:
        stem = title

    # 旧题库的短选择题常把“B。判断依据……”整段塞进答案；拆成答案 + 一张判断依据卡。
    if not steps:
        choice_answer = re.match(
            r"^\s*\*{0,2}([A-D])\*{0,2}\s*[。.．:：]\s*(.+)$",
            answer,
            re.S,
        )
        if choice_answer:
            answer = choice_answer.group(1)
            steps = [Step(title="判断依据", body=choice_answer.group(2).strip())]

    if not pitfalls:
        pitfalls = extract_pitfalls(body)
    # 去重，保持顺序。
    pitfalls = list(dict.fromkeys(p.strip() for p in pitfalls if p.strip()))

    # 4) 如果答案为空但步骤有结论，抽结果清单作为「答案」。
    if not answer and steps:
        if len(steps) >= 2:
            answer = summarize_step_results(steps)
        if not answer:
            last = steps[-1]
            candidate = last.body or last.title
            bold = re.search(r"\*\*(.+?)\*\*", candidate, re.S)
            if bold:
                answer = bold.group(1).strip()
            else:
                sentences = split_sentences(candidate)
                answer = sentences[-1] if sentences else short_text(candidate, 160)

    # 5) 识别正确选项。
    correct_key = detect_correct_key(answer, options)
    for option in options:
        option.correct = bool(correct_key and option.key == correct_key)

    if not title:
        title = short_text(stem, 70) or f"第 {number} 题"
        title, tags = extract_tags(title, chapter)

    return Question(
        number=number,
        title=title,
        stem=stem.strip(),
        options=options,
        answer=answer.strip(),
        steps=steps,
        figures=figures,
        pitfalls=pitfalls,
        tags=tags,
        chapter=chapter,
        correct_key=correct_key,
    )


def detect_correct_key(answer: str, options: list[Option]) -> str:
    if not options:
        return ""
    value = str(answer or "").strip()
    if not value:
        return ""
    patterns = [
        r"^\s*\**\s*([A-H])\s*\**\s*$",
        r"(?:答案|正确选项|故选|应选|选)\s*[:：]?\s*[（(]?\s*([A-H])\s*[）)]?",
        r"^\s*\**\s*([A-H])\s*\**\s*[.、)。]",
        r"\b([A-H])\s*(?:项)?\s*(?:正确|对)\b",
    ]
    for pattern in patterns:
        m = re.search(pattern, value, re.I)
        if m:
            key = m.group(1).upper()
            if any(opt.key == key for opt in options):
                return key
    return ""


def parse_numbered_bold(text: str, source_path: Path | None) -> list[Question]:
    lines = str(text or "").replace("\r\n", "\n").split("\n")
    questions: list[Question] = []
    chapter = ""
    i = 0
    number = 0
    while i < len(lines):
        line = lines[i]
        chapter_match = re.match(r"^##\s+(.+?)\s*$", line)
        if chapter_match:
            chapter = collapse_ws(chapter_match.group(1))
            i += 1
            continue
        q_match = re.match(r"^\*\*(\d+)\.\*\*\s*(.*)$", line)
        if not q_match:
            i += 1
            continue
        title = q_match.group(2).strip()
        body_lines: list[str] = []
        i += 1
        while i < len(lines):
            nxt = lines[i]
            if re.match(r"^\*\*\d+\.\*\*", nxt) or re.match(r"^##\s+", nxt):
                break
            body_lines.append(nxt)
            i += 1
        number += 1
        questions.append(parse_question_body(title, "\n".join(body_lines), chapter, number, source_path))
    return questions


def parse_h2_questions(text: str, source_path: Path | None) -> list[Question]:
    lines = str(text or "").replace("\r\n", "\n").split("\n")
    headings: list[tuple[int, str]] = []
    for i, line in enumerate(lines):
        m = re.match(r"^##\s+(.+?)\s*$", line)
        if m:
            headings.append((i, collapse_ws(m.group(1))))
    questions: list[Question] = []
    number = 0
    for idx, (start, heading) in enumerate(headings):
        end = headings[idx + 1][0] if idx + 1 < len(headings) else len(lines)
        body = "\n".join(lines[start + 1 : end]).strip()
        looks_like_question = bool(
            re.match(r"^(?:题|第\s*\d+\s*题|Question|Q\s*\d+|\d+\s*[.、])", heading, re.I)
            or re.search(r"[（(][^）)]*(?:分钟|分|题)[）)]\s*$", heading)
            or "### 题干" in body
        )
        if not looks_like_question:
            continue
        # 跳过“## 题 1”后面没有内容的空块。
        if not body and "题" in heading:
            continue
        number += 1
        questions.append(parse_question_body(heading, body, "", number, source_path))
    return questions


def parse_document(source: Path) -> Document:
    text = source.read_text(encoding="utf-8-sig", errors="replace")
    lines = text.replace("\r\n", "\n").split("\n")
    title, subject, notes = extract_meta(lines)
    if re.search(r"^\*\*\d+\.\*\*", text, re.M):
        questions = parse_numbered_bold(text, source)
    else:
        questions = parse_h2_questions(text, source)

    # 单题 Markdown：没有 ## 题，但存在 ### 题干
    if not questions and "### 题干" in text:
        first_heading = next((re.sub(r"^#+\s*", "", line).strip() for line in lines if line.startswith("# ")), "")
        questions = [parse_question_body(first_heading or infer_title_from_text(text), text, "", 1, source)]

    if not title:
        title = source.stem
    return Document(title=title, subject=subject, source_path=source, questions=questions, notes=notes)


# ---------------------------------------------------------------------------
# 公式：matplotlib.mathtext -> 内嵌 SVG
# ---------------------------------------------------------------------------

_FORMULA_CACHE: dict[tuple[str, bool], str] = {}


def formula_svg(tex: str, display: bool) -> str:
    key = (tex, display)
    if key in _FORMULA_CACHE:
        return _FORMULA_CACHE[key]
    raw = tex.strip()
    if len(raw) > MAX_FORMULA_CHARS or CJK_RE.search(raw):
        return ""
    expr = raw
    if expr.startswith("$$") and expr.endswith("$$"):
        expr = expr[2:-2]
    elif expr.startswith("\\[") and expr.endswith("\\]"):
        expr = expr[2:-2]
    elif expr.startswith("\\(") and expr.endswith("\\)"):
        expr = expr[2:-2]
    elif expr.startswith("$") and expr.endswith("$"):
        expr = expr[1:-1]
    expr = expr.strip()
    if not expr:
        return ""
    try:
        from matplotlib import mathtext
        from matplotlib.font_manager import FontProperties

        buf = io.BytesIO()
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            mathtext.math_to_image(
                f"${expr}$",
                buf,
                prop=FontProperties(size=14 if display else 11.5),
                dpi=180,
                format="svg",
            )
        data = base64.b64encode(buf.getvalue()).decode("ascii")
        cls = "math-block" if display else "math-inline"
        result = f'<img class="{cls}" alt="{esc(raw)}" src="data:image/svg+xml;base64,{data}">'
    except Exception:
        result = f'<code class="tex-fallback">{esc(raw)}</code>'
    _FORMULA_CACHE[key] = result
    return result


def protect_formulas(text: str) -> tuple[str, list[tuple[str, bool]]]:
    formulas: list[tuple[str, bool]] = []

    def repl(match: re.Match[str]) -> str:
        token = match.group(0)
        display = token.startswith("$$") or token.startswith("\\[")
        formulas.append((token, display))
        return f"@@MATH{len(formulas) - 1}@@"

    return FORMULA_RE.sub(repl, str(text or "")), formulas


def restore_formulas(text: str, formulas: list[tuple[str, bool]]) -> str:
    for idx, (token, display) in enumerate(formulas):
        rendered = formula_svg(token, display)
        if not rendered:
            rendered = f'<code class="tex-fallback">{esc(token)}</code>'
        text = text.replace(f"@@MATH{idx}@@", rendered)
    return text


def inline_md(text: str) -> str:
    value, formulas = protect_formulas(str(text or ""))
    value = html.escape(value, quote=False)
    # 行内代码先占位，避免其中的 * / ` 被误处理。
    codes: list[str] = []

    def code_repl(match: re.Match[str]) -> str:
        codes.append(match.group(1))
        return f"@@CODE{len(codes) - 1}@@"

    value = re.sub(r"`([^`]+)`", code_repl, value)
    value = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", r"\1", value)
    value = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1", value)
    value = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", value)
    value = re.sub(r"__([^_]+)__", r"<strong>\1</strong>", value)
    value = re.sub(r"~~([^~]+)~~", r"<del>\1</del>", value)
    value = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"<em>\1</em>", value)
    for idx, code in enumerate(codes):
        value = value.replace(f"@@CODE{idx}@@", f"<code>{esc(code)}</code>")
    return restore_formulas(value, formulas)


def inline_md_no_math(text: str) -> str:
    return inline_md(text)


def table_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def is_table_row(line: str) -> bool:
    return bool(re.match(r"^\s*\|.*\|\s*$", line))


def is_table_sep(line: str) -> bool:
    return is_table_row(line) and all(re.match(r"^:?-{3,}:?$", cell) for cell in table_cells(line))


def render_table(lines: list[str]) -> str:
    rows = [table_cells(line) for line in lines if not is_table_sep(line)]
    if not rows:
        return ""
    header = rows[0]
    body = rows[1:]
    out = ['<div class="table-wrap"><table><thead><tr>']
    out.extend(f"<th>{inline_md(cell)}</th>" for cell in header)
    out.append("</tr></thead><tbody>")
    for row in body:
        out.append("<tr>" + "".join(f"<td>{inline_md(cell)}</td>" for cell in row) + "</tr>")
    out.append("</tbody></table></div>")
    return "".join(out)


def render_prose(text: str) -> str:
    value = str(text or "").replace("\r\n", "\n").strip()
    if not value:
        return ""
    # 多行 $$...$$ / \[...\] 先压成一行，避免被按行拆成“$$ / 公式 / $$”三段。
    value = re.sub(
        r"\$\$\s*\n(.*?)\n\s*\$\$",
        lambda m: "$$" + re.sub(r"\s*\n\s*", " ", m.group(1)) + "$$",
        value,
        flags=re.S,
    )
    value = re.sub(
        r"\\\[\s*\n(.*?)\n\s*\\\]",
        lambda m: "\\[" + re.sub(r"\s*\n\s*", " ", m.group(1)) + "\\]",
        value,
        flags=re.S,
    )
    blocks = re.split(r"\n\s*\n", value)
    out: list[str] = []
    for block in blocks:
        lines = [line for line in block.split("\n") if line.strip()]
        if not lines:
            continue
        display_segments = re.split(r"(\$\$.*?\$\$|\\\[.*?\\\])", block, flags=re.S)
        if len(display_segments) > 1:
            for segment in display_segments:
                if not segment.strip():
                    continue
                if re.fullmatch(r"\s*(\$\$.*\$\$|\\\[.*\\\])\s*", segment, re.S):
                    out.append(f'<div class="math-line">{inline_md(segment.strip())}</div>')
                else:
                    prose_lines = [line for line in segment.splitlines() if line.strip()]
                    if prose_lines:
                        out.append("<p>" + "<br>".join(inline_md(line) for line in prose_lines) + "</p>")
            continue
        stripped_block = block.strip()
        if (
            (stripped_block.startswith("$$") and stripped_block.endswith("$$"))
            or (stripped_block.startswith("\\[") and stripped_block.endswith("\\]"))
        ):
            out.append(f'<div class="math-line">{inline_md(stripped_block)}</div>')
            continue
        if len(lines) >= 2 and is_table_row(lines[0]) and is_table_sep(lines[1]):
            out.append(render_table(lines))
            continue
        if all(re.match(r"^\s*[-*+]\s+", line) for line in lines):
            out.append("<ul>" + "".join(f"<li>{inline_md(BULLET_RE.sub('', line))}</li>" for line in lines) + "</ul>")
            continue
        if all(re.match(r"^\s*\d+[.、)]\s+", line) for line in lines):
            out.append("<ol>" + "".join(f"<li>{inline_md(ORDERED_RE.sub('', line))}</li>" for line in lines) + "</ol>")
            continue
        if all(line.strip().startswith(">") for line in lines):
            inner = "<br>".join(inline_md(re.sub(r"^\s*>\s?", "", line)) for line in lines)
            out.append(f"<blockquote>{inner}</blockquote>")
            continue
        if lines[0].strip().startswith("```"):
            code = "\n".join(line for line in lines if not line.strip().startswith("```"))
            out.append(f"<pre><code>{esc(code)}</code></pre>")
            continue
        # 单独成行的公式用块级展示；其余用段落。
        if len(lines) == 1 and re.match(r"^\s*(\$\$.*\$\$|\\\[.*\\\])\s*$", lines[0], re.S):
            out.append(f'<div class="math-line">{inline_md(lines[0])}</div>')
            continue
        out.append("<p>" + "<br>".join(inline_md(line) for line in lines) + "</p>")
    return "\n".join(out)


# ---------------------------------------------------------------------------
# 解题路径图 SVG
# ---------------------------------------------------------------------------


def wrap_chars(text: str, width: int = 34, max_lines: int = 4) -> list[str]:
    value = collapse_ws(text)
    if not value:
        return [""]
    lines: list[str] = []
    remaining = value
    while remaining and len(lines) < max_lines:
        if len(remaining) <= width:
            lines.append(remaining)
            remaining = ""
            break
        cut = width
        # 优先在标点/空格处断行。
        for punct in "，。；;、：: ":
            pos = remaining.rfind(punct, 0, width + 1)
            if pos >= max(10, width // 2):
                cut = pos + 1
                break
        lines.append(remaining[:cut].strip())
        remaining = remaining[cut:].strip()
    if remaining and lines:
        lines[-1] = lines[-1].rstrip("，。；;、 ") + "…"
    return lines or [""]


def svg_text_block(lines: list[str], x: float, y: float, line_height: float = 21, size: int = 16, color: str = "#20304a") -> str:
    out = [f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{color}" font-family="Microsoft YaHei, PingFang SC, Noto Sans SC, sans-serif">']
    for idx, line in enumerate(lines):
        dy = 0 if idx == 0 else line_height
        out.append(f'<tspan x="{x:.1f}" dy="{dy}">{esc(line)}</tspan>')
    out.append("</text>")
    return "".join(out)


def build_map_nodes(q: Question) -> list[dict[str, object]]:
    nodes: list[dict[str, object]] = []
    stem_short = short_text(readable_math(q.stem), 68) or "先读题干，圈出已知量与所求量"
    nodes.append({"label": "题干", "text": stem_short, "kind": "start"})
    if q.steps:
        for idx, step in enumerate(q.steps, 1):
            raw = step.title or step.body
            label = f"第 {idx} 步"
            nodes.append({"label": label, "text": short_text(readable_math(raw), 66) or "完成这一步的推导/计算", "kind": "step"})
    else:
        nodes.append({"label": "思路", "text": "先定考点，再选公式，最后代值并检查单位/条件", "kind": "step"})
    answer_short = short_text(readable_math(q.answer), 70)
    if answer_short:
        nodes.append({"label": "结论", "text": answer_short, "kind": "answer"})
    return nodes


def render_svg_map(q: Question) -> str:
    nodes = build_map_nodes(q)
    width = 860.0
    node_x = 64.0
    node_w = 708.0
    top = 56.0
    gap = 28.0
    heights: list[float] = []
    wrapped: list[list[str]] = []
    for node in nodes:
        lines = wrap_chars(str(node["text"]), width=36, max_lines=4)
        wrapped.append(lines)
        heights.append(max(62.0, 38.0 + len(lines) * 21.0))

    total_h = top + sum(heights) + gap * (len(nodes) - 1) + 50
    if q.pitfalls:
        total_h += 86
    out = [
        f'<svg class="step-map" viewBox="0 0 {width:.0f} {total_h:.0f}" role="img" aria-label="解题步骤路径图：题干到步骤到结论">',
        "<defs>",
        '<marker id="cwbArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">',
        '<path d="M 0 0 L 10 5 L 0 10 z" fill="#7a8ba8"/>',
        "</marker>",
        "</defs>",
        '<text x="64" y="28" font-size="13" fill="#64748b" font-family="Microsoft YaHei, PingFang SC, Noto Sans SC, sans-serif">解题路径 · 题干 → 步骤 → 结论</text>',
    ]
    y = top
    centers: list[float] = []
    for idx, (node, lines, height) in enumerate(zip(nodes, wrapped, heights)):
        kind = str(node["kind"])
        palette = {
            "start": ("#eaf2ff", "#2f6fed", "#1d4ed8"),
            "step": ("#ecfdf5", "#0f766e", "#115e59"),
            "answer": ("#fff7ed", "#d97706", "#92400e"),
        }[kind]
        fill, stroke, label_color = palette
        out.append(
            f'<rect x="{node_x:.1f}" y="{y:.1f}" width="{node_w:.1f}" height="{height:.1f}" rx="15" '
            f'fill="{fill}" stroke="{stroke}" stroke-width="1.4"/>'
        )
        out.append(
            f'<rect x="{node_x + 16:.1f}" y="{y + 12:.1f}" width="58" height="22" rx="11" fill="{stroke}" opacity="0.12"/>'
        )
        out.append(
            f'<text x="{node_x + 45:.1f}" y="{y + 28:.1f}" text-anchor="middle" font-size="12" font-weight="600" '
            f'fill="{label_color}" font-family="Microsoft YaHei, PingFang SC, Noto Sans SC, sans-serif">{esc(str(node["label"]))}</text>'
        )
        out.append(svg_text_block(lines, node_x + 88, y + 29, line_height=21, size=15, color="#20304a"))
        centers.append(y + height / 2)
        if idx < len(nodes) - 1:
            next_y = y + height + gap
            x_mid = node_x + 28
            out.append(
                f'<path d="M {x_mid:.1f} {y + height:.1f} L {x_mid:.1f} {next_y - 2:.1f}" '
                f'stroke="#7a8ba8" stroke-width="1.6" fill="none" marker-end="url(#cwbArrow)"/>'
            )
        y += height + gap

    if q.pitfalls:
        py = y + 4
        text = "；".join(short_text(p, 68) for p in q.pitfalls[:2])
        out.append(
            f'<rect x="{node_x:.1f}" y="{py:.1f}" width="{node_w:.1f}" height="58" rx="13" '
            f'fill="#fef2f2" stroke="#ef4444" stroke-width="1.3" stroke-dasharray="5 4"/>'
        )
        out.append(
            f'<text x="{node_x + 18:.1f}" y="{py + 24:.1f}" font-size="12" font-weight="600" fill="#b91c1c" '
            f'font-family="Microsoft YaHei, PingFang SC, Noto Sans SC, sans-serif">易错提醒</text>'
        )
        out.append(svg_text_block(wrap_chars(text, width=54, max_lines=2), node_x + 92, py + 24, line_height=19, size=14, color="#7f1d1d"))

    out.append("</svg>")
    return '<div class="step-map-wrap">' + "".join(out) + "</div>"


# ---------------------------------------------------------------------------
# HTML 模板
# ---------------------------------------------------------------------------


CSS = r"""
:root{
  --ink:#162033; --muted:#5f6f86; --line:#dbe4f0; --paper:#f4f7fb; --card:#ffffff;
  --blue:#2f6fed; --teal:#0f766e; --amber:#d97706; --red:#dc2626;
  --shadow:0 8px 24px rgba(24,39,75,.07);
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{
  margin:0; color:var(--ink); background:
    radial-gradient(1100px 500px at 15% -10%, #e7efff 0, transparent 60%),
    radial-gradient(900px 500px at 95% 0, #e8fbf6 0, transparent 55%),
    var(--paper);
  font-family:"Microsoft YaHei","PingFang SC","Noto Sans SC","Segoe UI",sans-serif;
  line-height:1.75; -webkit-font-smoothing:antialiased;
}
.page{max-width:1080px;margin:0 auto;padding:28px 22px 72px}
.hero{
  position:relative; overflow:hidden; border:1px solid rgba(47,111,237,.16); border-radius:22px;
  padding:26px 28px 22px; background:linear-gradient(135deg,rgba(255,255,255,.94),rgba(246,250,255,.90));
  box-shadow:var(--shadow);
}
.hero::after{content:"";position:absolute;right:-70px;top:-90px;width:260px;height:260px;border-radius:50%;
  background:radial-gradient(circle,rgba(47,111,237,.16),transparent 68%);pointer-events:none}
.eyebrow{font-size:11px;letter-spacing:.16em;font-weight:700;color:var(--blue);text-transform:uppercase}
h1{font-size:30px;line-height:1.3;margin:8px 0 8px;letter-spacing:-.02em}
.hero-sub{margin:0;color:var(--muted);font-size:14px;max-width:760px}
.hero-meta{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
.pill{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:3px 10px;border-radius:999px;
  border:1px solid var(--line);background:#fff;color:#42526b}
.pill.blue{color:#1d4ed8;border-color:#bfd4ff;background:#eef4ff}
.pill.green{color:#0f766e;border-color:#b7e4d8;background:#effcf8}
.toolbar{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px;position:relative;z-index:1}
.btn{
  appearance:none;border:1px solid #cdd8e8;background:#fff;color:#26364f;border-radius:10px;
  padding:7px 13px;font:inherit;font-size:12.5px;cursor:pointer;transition:.16s ease;
}
.btn:hover{border-color:#9fb6d8;background:#f8fbff;transform:translateY(-1px)}
.btn.primary{background:var(--blue);border-color:var(--blue);color:#fff}
.btn.primary:hover{background:#245bd0}
.btn.ghost{background:transparent}
.toc{display:flex;gap:8px;overflow:auto;padding:18px 2px 4px;scrollbar-width:thin}
.toc a{
  flex:none;text-decoration:none;color:#3c4a60;background:rgba(255,255,255,.78);border:1px solid var(--line);
  border-radius:999px;padding:4px 10px;font-size:12px;white-space:nowrap;
}
.toc a:hover{border-color:#9fb6d8;color:var(--blue)}
.q-list{display:flex;flex-direction:column;gap:22px;margin-top:18px}
.q-card{
  background:var(--card);border:1px solid var(--line);border-radius:20px;box-shadow:var(--shadow);
  padding:24px 26px 22px;scroll-margin-top:20px;
}
.q-head{display:flex;gap:14px;align-items:flex-start}
.q-no{
  flex:none;width:42px;height:42px;border-radius:13px;background:#eef4ff;color:#1d4ed8;
  display:flex;align-items:center;justify-content:center;font-weight:800;font-size:14px;letter-spacing:.02em;
}
.q-title-wrap{flex:1;min-width:0}
.q-title{margin:0;font-size:19px;line-height:1.5;letter-spacing:-.01em}
.q-tags{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}
.tag{font-size:11px;line-height:18px;padding:0 8px;border-radius:999px;background:#f1f5fb;color:#52627a;border:1px solid #e2e9f3}
.q-toggle{flex:none;font-size:12px;padding:5px 11px;border-radius:9px;border:1px solid #cdd8e8;background:#fff;color:#33445f;cursor:pointer}
.q-toggle:hover{background:#f7faff}
.block{margin-top:18px;padding-top:16px;border-top:1px dashed #e3eaf4}
.block:first-of-type{border-top:none;padding-top:0}
.block-label{display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;letter-spacing:.08em;color:#71809a;text-transform:uppercase;margin-bottom:8px}
.block-label::before{content:"";width:4px;height:14px;border-radius:2px;background:#b9c9e2}
.stem .block-label::before{background:var(--blue)}
.options .block-label::before{background:#7c3aed}
.answer .block-label::before{background:var(--amber)}
.steps .block-label::before{background:var(--teal)}
.map .block-label::before{background:#0ea5e9}
.pitfalls .block-label::before{background:var(--red)}
.prose{font-size:14.5px;color:#26364f}
.prose p{margin:0 0 9px}
.prose p:last-child{margin-bottom:0}
.prose strong{color:#10233f;font-weight:700}
.prose code{font-family:"Cascadia Code","Consolas",monospace;font-size:.92em;background:#f2f6fc;border:1px solid #e1e9f5;border-radius:5px;padding:1px 5px}
.prose blockquote{margin:8px 0;padding:8px 12px;border-left:3px solid #b7c9e8;background:#f8fbff;color:#4b5d76;border-radius:0 8px 8px 0}
.prose ul,.prose ol{margin:6px 0;padding-left:22px}
.prose li{margin:3px 0}
.table-wrap{overflow:auto;margin:10px 0;border:1px solid #e2eaf5;border-radius:10px}
table{border-collapse:collapse;width:100%;font-size:13px;min-width:380px}
th,td{padding:7px 10px;border-bottom:1px solid #edf1f8;text-align:left;vertical-align:top}
th{background:#f7faff;color:#43536b;font-weight:650}
tr:last-child td{border-bottom:none}
.option-list{display:flex;flex-direction:column;gap:8px}
.option{
  display:flex;gap:10px;align-items:flex-start;padding:10px 12px;border:1px solid #e5ebf4;border-radius:12px;
  background:#fbfcff;transition:.16s ease;
}
.option:hover{border-color:#c6d6ec;background:#fff}
.option.is-correct{border-color:#86d3bd;background:#f1fcf8;box-shadow:0 0 0 1px rgba(15,118,110,.05) inset}
.option-key{
  flex:none;width:24px;height:24px;border-radius:8px;background:#eef3fb;color:#44546c;
  display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;
}
.option.is-correct .option-key{background:var(--teal);color:#fff}
.option-body{flex:1;font-size:14px;min-width:0}
.option-badge{flex:none;font-size:11px;color:var(--teal);background:#dcfce7;border:1px solid #a7f3d0;border-radius:999px;padding:1px 7px;margin-top:2px}
.answer-box{border:1px solid #fde3b3;background:linear-gradient(135deg,#fffaf0,#fffdf8);border-radius:12px;padding:12px 14px}
.answer-box .answer-main{font-size:16px;font-weight:700;color:#92400e;line-height:1.7}
.answer-box .answer-main code,.answer-box .answer-main .math-inline{background:transparent}
.steps-list{display:flex;flex-direction:column;gap:10px}
.step-card{display:flex;gap:12px;align-items:flex-start;border:1px solid #e1eeea;background:#fbfffd;border-radius:13px;padding:12px 14px}
.step-no{flex:none;width:26px;height:26px;border-radius:9px;background:var(--teal);color:#fff;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}
.step-body{flex:1;min-width:0;font-size:14px;color:#26364f}
.step-title{font-weight:700;color:#115e59;margin-bottom:4px}
.step-body p{margin:0 0 7px}
.step-body p:last-child{margin-bottom:0}
.step-map-wrap{margin-top:8px;border:1px solid #e2eaf5;border-radius:14px;background:linear-gradient(180deg,#fbfdff,#f7fbff);padding:8px 6px}
.step-map{display:block;width:100%;height:auto}
.figure-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin-top:8px}
.figure-card{margin:0;border:1px solid #e2eaf5;border-radius:12px;overflow:hidden;background:#fff}
.figure-card img{display:block;width:100%;height:auto;max-height:360px;object-fit:contain;background:#fff}
.figure-card figcaption{font-size:11.5px;color:#61718a;padding:7px 10px;border-top:1px solid #edf1f8;line-height:1.6}
.pitfall-box{border:1px solid #fecaca;background:#fff7f7;border-radius:12px;padding:10px 13px}
.pitfall-item{position:relative;padding-left:18px;font-size:13.5px;color:#7f1d1d;margin:4px 0}
.pitfall-item::before{content:"!";position:absolute;left:0;top:1px;width:13px;height:13px;border-radius:50%;background:#ef4444;color:#fff;font-size:9px;line-height:13px;text-align:center;font-weight:700}
.pitfall-item p{margin:0}
.empty-question{padding:16px;border:1px dashed #cdd8e8;border-radius:12px;color:#64748b;font-size:13.5px}
.footer{margin-top:28px;text-align:center;color:#7b8aa2;font-size:12px;line-height:1.8}
.math-inline{display:inline-block;max-height:2.2em;vertical-align:-.35em;margin:0 1px;max-width:100%}
.math-block{display:block;max-width:100%;height:auto;margin:7px auto;max-height:150px;object-fit:contain}
.math-line{text-align:center;margin:8px 0}
.tex-fallback{font-family:"Cascadia Code","Consolas",monospace;font-size:.92em;background:#f3f6fb;border:1px solid #e0e8f4;border-radius:5px;padding:1px 5px;color:#334155}
.is-collapsed .answer,.is-collapsed .steps,.is-collapsed .map,.is-collapsed .pitfalls,.is-collapsed .figures{display:none}
.is-collapsed .q-toggle{background:#eef4ff;border-color:#bfd4ff;color:#1d4ed8}
body.quiz-mode .answer,body.quiz-mode .steps,body.quiz-mode .map,body.quiz-mode .pitfalls{display:none}
body.quiz-mode .q-toggle{display:none}
.master-btn{flex:none;font-size:11.5px;padding:3px 8px;border-radius:7px;border:1px solid #d7e2f0;background:#fff;color:#56657c;cursor:pointer}
.master-btn.is-mastered{background:#ecfdf5;border-color:#86d3bd;color:#0f766e;font-weight:700}
.q-card.is-mastered{border-color:#a7e3d1;box-shadow:0 8px 24px rgba(15,118,110,.08)}
@media (max-width:720px){
  .page{padding:16px 12px 52px}
  .hero{padding:20px 18px;border-radius:17px}
  h1{font-size:23px}
  .q-card{padding:18px 15px 16px;border-radius:16px}
  .q-head{gap:10px}
  .q-no{width:36px;height:36px;border-radius:11px;font-size:12px}
  .q-title{font-size:16.5px}
  .q-toggle{display:none}
  .step-map-wrap{overflow:auto}
  .step-map{min-width:620px}
  .figure-grid{grid-template-columns:1fr}
}
@media print{
  body{background:#fff}
  .page{max-width:none;padding:0}
  .hero{box-shadow:none;border:none;border-bottom:2px solid #111;border-radius:0;padding:0 0 12px;background:#fff}
  .hero::after,.toolbar,.toc,.q-toggle,.master-btn{display:none!important}
  .q-list{gap:12px}
  .q-card{box-shadow:none;break-inside:avoid;page-break-inside:avoid;border-color:#bbb;padding:12px 0;border-radius:0;border-left:none;border-right:none}
  .q-card + .q-card{border-top:1px solid #bbb}
  .step-map-wrap{break-inside:avoid}
  .math-block{max-height:110px}
  .footer{display:none}
}
"""

JS = r"""
(function(){
  var KEY='dsh-control-workbench.explain-mastered.v1';
  var store={};
  try{store=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){store={}}
  function keyFor(card){return card.getAttribute('data-qkey')||''}
  function updateCount(){
    var all=document.querySelectorAll('.q-card');
    var done=document.querySelectorAll('.q-card.is-mastered');
    var el=document.getElementById('masteredCount');
    if(el) el.textContent=done.length+' / '+all.length;
  }
  function apply(){
    document.querySelectorAll('.q-card').forEach(function(card){
      var k=keyFor(card);
      if(store[k]){card.classList.add('is-mastered');var b=card.querySelector('.master-btn');if(b)b.classList.add('is-mastered');}
    });
    updateCount();
  }
  document.addEventListener('click',function(event){
    var btn=event.target.closest('[data-action]');
    if(!btn) return;
    var action=btn.getAttribute('data-action');
    if(action==='expand'||action==='collapse'){
      document.querySelectorAll('.q-card').forEach(function(card){
        card.classList.toggle('is-collapsed',action==='collapse');
        var t=card.querySelector('.q-toggle');
        if(t) t.textContent=action==='collapse'?'看答案':'收起答案';
      });
      return;
    }
    if(action==='quiz'){
      var on=document.body.classList.toggle('quiz-mode');
      btn.textContent=on?'退出自测模式':'先自测（隐藏答案）';
      return;
    }
    if(action==='print'){window.print();return;}
    if(action==='toggle-card'){
      var card=btn.closest('.q-card');
      if(!card) return;
      card.classList.toggle('is-collapsed');
      btn.textContent=card.classList.contains('is-collapsed')?'看答案':'收起答案';
      return;
    }
    if(action==='master'){
      var card=btn.closest('.q-card');
      if(!card) return;
      var k=keyFor(card);
      if(store[k]){delete store[k];card.classList.remove('is-mastered');btn.classList.remove('is-mastered');}
      else{store[k]=1;card.classList.add('is-mastered');btn.classList.add('is-mastered');}
      try{localStorage.setItem(KEY,JSON.stringify(store))}catch(e){}
      updateCount();
    }
  });
  apply();
})();
"""


def render_option(option: Option, has_answer: bool) -> str:
    classes = "option" + (" is-correct" if option.correct else "")
    badge = '<span class="option-badge">正确项</span>' if option.correct else ""
    return (
        f'<div class="{classes}">'
        f'<span class="option-key">{esc(option.key)}</span>'
        f'<div class="option-body">{render_prose(option.text)}</div>'
        f"{badge}</div>"
    )


def render_question(q: Question, total: int) -> str:
    qid = f"q{q.number}"
    tags = "".join(f'<span class="tag">{esc(tag)}</span>' for tag in q.tags)
    collapsed = False
    correct_note = f" · 正确项 {esc(q.correct_key)}" if q.correct_key else ""
    head = (
        f'<div class="q-head">'
        f'<span class="q-no">{q.number:02d}</span>'
        f'<div class="q-title-wrap"><h2 class="q-title">{esc(q.title)}</h2>'
        f'<div class="q-tags">{tags}</div></div>'
        f'<button class="master-btn" type="button" data-action="master">标记掌握</button>'
        f'<button class="q-toggle" type="button" data-action="toggle-card">收起答案</button>'
        f"</div>"
    )
    parts = [f'<article class="q-card" id="{qid}" data-qkey="q{q.number}:{esc(q.title)}">', head]

    stem_html = render_prose(q.stem) or '<div class="empty-question">这道题没有单独写题干；请把题目原文放到「### 题干」下。</div>'
    parts.append(
        f'<section class="block stem"><div class="block-label">题干</div><div class="prose">{stem_html}</div></section>'
    )

    if q.options:
        option_html = "".join(render_option(opt, bool(q.correct_key)) for opt in q.options)
        parts.append(
            f'<section class="block options"><div class="block-label">选项 · 逐项看</div>'
            f'<div class="option-list">{option_html}</div></section>'
        )

    if q.answer:
        parts.append(
            f'<section class="block answer"><div class="block-label">答案{correct_note}</div>'
            f'<div class="answer-box"><div class="answer-main">{render_prose(q.answer)}</div></div></section>'
        )
    elif not q.steps:
        parts.append(
            '<section class="block answer"><div class="block-label">答案</div>'
            '<div class="empty-question">还没有写答案。推荐在「### 答案」下写一句结论。</div></section>'
        )

    if q.steps:
        step_html = []
        for idx, step in enumerate(q.steps, 1):
            title = f'<div class="step-title">{inline_md(step.title)}</div>' if step.title else ""
            body = render_prose(step.body) if step.body else ""
            step_html.append(
                f'<div class="step-card"><span class="step-no">{idx}</span>'
                f'<div class="step-body">{title}{body}</div></div>'
            )
        parts.append(
            f'<section class="block steps"><div class="block-label">解题步骤 · 一步一卡</div>'
            f'<div class="steps-list">{"".join(step_html)}</div></section>'
        )

    if q.figures:
        figs = []
        for fig in q.figures:
            src = fig.data_uri or fig.src
            if not src:
                continue
            caption = fig.caption or fig.alt or "题图"
            figs.append(
                f'<figure class="figure-card"><img src="{esc(src)}" alt="{esc(fig.alt or caption)}" loading="lazy">'
                f"<figcaption>{esc(caption)}</figcaption></figure>"
            )
        if figs:
            parts.append(
                f'<section class="block figures"><div class="block-label">题图 / 示意图</div>'
                f'<div class="figure-grid">{"".join(figs)}</div></section>'
            )

    if q.steps or q.answer:
        parts.append(
            f'<section class="block map"><div class="block-label">解题路径图</div>{render_svg_map(q)}</section>'
        )

    if q.pitfalls:
        items = "".join(f'<div class="pitfall-item">{render_prose(p)}</div>' for p in q.pitfalls)
        parts.append(
            f'<section class="block pitfalls"><div class="block-label">易错提醒</div>'
            f'<div class="pitfall-box">{items}</div></section>'
        )

    parts.append("</article>")
    return "".join(parts)


def render_document(doc: Document) -> str:
    qcount = len(doc.questions)
    subject = doc.subject or "通用"
    toc = "".join(
        f'<a href="#q{q.number}">{q.number:02d} · {esc(short_text(q.title, 26))}</a>'
        for q in doc.questions
    )
    body = "\n".join(render_question(q, qcount) for q in doc.questions)
    if not body:
        body = '<div class="empty-question">没有识别到题目。请用 `## 题 1：标题` 分题，并在下面写 `### 题干`、`### 选项`、`### 答案`、`### 解题步骤`。</div>'
    source_name = doc.source_path.name if doc.source_path else "直接输入"
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(doc.title)} · 详细解析</title>
<style>{CSS}</style>
</head>
<body>
<main class="page">
<header class="hero">
  <div class="eyebrow">详解工坊 · 所有科目通用</div>
  <h1>{esc(doc.title)}</h1>
  <p class="hero-sub">每道题按「题干 → 选项 → 答案 → 步骤 → 路径图 → 易错」拆开；每个选项、每个步骤独立成段，先看结构再记细节。</p>
  <div class="hero-meta">
    <span class="pill blue">科目 · {esc(subject)}</span>
    <span class="pill">共 {qcount} 题</span>
    <span class="pill green">已掌握 <b id="masteredCount">0 / {qcount}</b></span>
    <span class="pill">来源 · {esc(source_name)}</span>
  </div>
  <div class="toolbar">
    <button class="btn primary" type="button" data-action="expand">展开全部答案</button>
    <button class="btn" type="button" data-action="collapse">收起全部答案</button>
    <button class="btn" type="button" data-action="quiz">先自测（隐藏答案）</button>
    <button class="btn ghost" type="button" data-action="print">打印 / 存 PDF</button>
  </div>
</header>
<nav class="toc" aria-label="题目导航">{toc}</nav>
<section class="q-list">{body}</section>
<footer class="footer">
  由工作台 `05-工具/详解.py` 生成 · 选项/答案/步骤/路径图自动拆段 · 公式与图片已内嵌，可离线阅读<br>
  原始文件：{esc(str(doc.source_path) if doc.source_path else "直接输入")}
</footer>
</main>
<script>{JS}</script>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def resolve_source(value: str) -> Path:
    raw = Path(value)
    candidates = []
    if raw.is_absolute():
        candidates.append(raw)
    else:
        candidates.extend([Path.cwd() / raw, WORKBENCH_ROOT / raw, WORKBENCH_ROOT / "05-工具" / raw])
    for candidate in candidates:
        if candidate.is_file():
            return candidate.resolve()
    raise FileNotFoundError(f"找不到输入文件：{value}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="通用详细解析排版器")
    parser.add_argument("source", nargs="?", help="Markdown 题目文件")
    parser.add_argument("--out", help="输出 HTML 路径")
    parser.add_argument("--title", help="覆盖页面标题")
    parser.add_argument("--subject", help="覆盖科目")
    parser.add_argument("--json", action="store_true", help="只输出 JSON 结果")
    parser.add_argument("--open", action="store_true", help="生成后用系统浏览器打开")
    args = parser.parse_args(argv)

    if not args.source:
        parser.print_help()
        return 2

    try:
        source = resolve_source(args.source)
        doc = parse_document(source)
        if args.title:
            doc.title = args.title.strip()
        if args.subject:
            doc.subject = args.subject.strip()
        if not doc.title:
            doc.title = source.stem
        if not doc.questions:
            raise ValueError("没有识别到题目；请检查是否用了 ## 题 1：标题 / ### 题干 的结构")

        if args.out:
            out = Path(args.out)
            if not out.is_absolute():
                out = (Path.cwd() / out).resolve()
        else:
            DEFAULT_OUT_DIR.mkdir(parents=True, exist_ok=True)
            out = DEFAULT_OUT_DIR / f"{safe_filename(doc.title or source.stem)}-详解.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(render_document(doc), encoding="utf-8")

        result = {
            "ok": True,
            "output": str(out),
            "title": doc.title,
            "subject": doc.subject,
            "questions": len(doc.questions),
            "source": str(source),
        }
        if args.json:
            print(json.dumps(result, ensure_ascii=False))
        else:
            print(f"已生成：{out}")
            print(f"题目数：{len(doc.questions)} · 科目：{doc.subject or '通用'}")
        if args.open and sys.platform.startswith("win"):
            os.startfile(str(out))  # type: ignore[attr-defined]
        return 0
    except Exception as exc:
        message = f"详解生成失败：{exc}"
        if args.json:
            print(json.dumps({"ok": False, "error": message}, ensure_ascii=False))
        else:
            print(message, file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
