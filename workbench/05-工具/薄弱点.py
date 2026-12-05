#!/usr/bin/env python3
"""薄弱点清单 1.0：把「知识地图状态 + 错题本 + 复习遗忘」合成一张可执行清单。

事实源：
  工作台配置.json 里主科目的 知识地图.md 的「## 章节表」
  同一科目的 错题本.md 的「## 记录表」
  05-工具/复习记录.csv（存在时）
输出：
  默认打印 JSON；--out 写 Markdown（也支持 .json）。

用法：
  python 05-工具\薄弱点.py
  python 05-工具\薄弱点.py --out 05-工具\薄弱点清单.md
  python 05-工具\薄弱点.py --date 2026-12-01
  python 05-工具\薄弱点.py --subject 基础课
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import 工作台配置 as wbcfg  # noqa: E402

_CFG = wbcfg.load()
_SUBJECT = _CFG["subjects"][0]
MAP = ROOT / _SUBJECT["dir"] / "知识地图.md"
WRONG = ROOT / _SUBJECT["wrong_book"]
REVIEW = HERE / "复习记录.csv"

STATUS_SCORE = {"未学": 24, "学过": 12, "能讲": 0}
ERROR_LABEL = {
    "C": "概念不清",
    "M": "模型/方法错",
    "J": "判断/推理错",
    "A": "算术/表达",
    "R": "审题",
    "T": "时间",
}
CHAPTER_RE = re.compile(r"第\s*(\d+)\s*章")


def read_lines(path: Path) -> list[str]:
    try:
        return path.read_text(encoding="utf-8").splitlines()
    except FileNotFoundError:
        return []


def split_row(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def parse_chapters() -> list[dict]:
    lines = read_lines(MAP)
    inside = False
    out = []
    for line in lines:
        s = line.strip()
        if s.startswith("## "):
            inside = s == "## 章节表"
            continue
        if not inside or not s.startswith("|"):
            continue
        cells = split_row(s)
        if len(cells) < 6 or not cells[0].isdigit():
            continue
        status = cells[-1] or "未学"
        if status not in STATUS_SCORE:
            status = "学过"
        out.append({"num": int(cells[0]), "name": cells[1], "status": status})
    return out


def parse_errors() -> tuple[list[dict], list[dict]]:
    lines = read_lines(WRONG)
    inside = False
    rows = []
    for line in lines:
        s = line.strip()
        if s.startswith("## "):
            inside = s == "## 记录表"
            continue
        if not inside or not s.startswith("|"):
            continue
        cells = split_row(s)
        if len(cells) < 7:
            continue
        day = cells[0]
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day):
            continue
        rows.append({
            "date": day,
            "source": cells[1],
            "title": cells[2],
            "code": cells[3].upper()[:1],
            "entry": cells[4],
            "reminder": cells[5],
        })
    return rows, []


def parse_lapses() -> list[dict]:
    if not REVIEW.exists():
        return []
    out = []
    try:
        with REVIEW.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                try:
                    lapses = int(row.get("lapses") or 0)
                except ValueError:
                    lapses = 0
                if lapses <= 0:
                    continue
                out.append({
                    "topic": (row.get("topic") or "").strip(),
                    "lapses": lapses,
                    "ease": float(row.get("ease") or 2.5),
                    "mode": (row.get("mode") or "long").strip(),
                })
    except Exception:
        return []
    return sorted(out, key=lambda x: (-x["lapses"], x["ease"]))


def chapter_for_source(source: str) -> int | None:
    m = CHAPTER_RE.search(source or "")
    return int(m.group(1)) if m else None


def action_for(status: str, errors: int) -> str:
    if status == "未学":
        return "先看导图 + 教材对应节，再做 2 道基础题"
    if status == "学过" and errors:
        return "回看错题的正确入口，做 3 道同型题"
    if status == "能讲" and errors:
        return "限时重做错题，检查是否还会在第一步卡住"
    if errors:
        return "按错因补一块，不整卷重刷"
    return "按计划推进，学完做 3 题自测"


def build(today: date | None = None) -> dict:
    today = today or date.today()
    chapters = parse_chapters()
    errors, _ = parse_errors()
    lapses = parse_lapses()

    by_num: dict[int, list[dict]] = defaultdict(list)
    unmatched = []
    for row in errors:
        num = chapter_for_source(row["source"])
        if num is None:
            unmatched.append(row)
        else:
            by_num[num].append(row)

    items = []
    for ch in chapters:
        errs = by_num.get(ch["num"], [])
        codes = Counter(row["code"] for row in errs if row["code"] in ERROR_LABEL)
        score = STATUS_SCORE.get(ch["status"], 12) + len(errs) * 3
        items.append({
            **ch,
            "chapter": f"第 {ch['num']} 章 {ch['name']}",
            "errors": len(errs),
            "codes": dict(codes),
            "main_code": codes.most_common(1)[0][0] if codes else "",
            "main_label": ERROR_LABEL.get(codes.most_common(1)[0][0], "") if codes else "",
            "score": score,
            "action": action_for(ch["status"], len(errs)),
            "latest": [row["title"] for row in errs[-2:]][::-1],
        })
    items.sort(key=lambda x: (-x["score"], x["num"]))
    for i, item in enumerate(items, 1):
        item["rank"] = i

    lapse_map = {x["topic"]: x for x in lapses}
    return {
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "date": today.isoformat(),
        "items": items,
        "top": items[:5],
        "total_errors": len(errors),
        "unmatched_errors": unmatched,
        "lapses": lapses[:5],
        "lapse_map": lapse_map,
    }


def render_markdown(data: dict) -> str:
    lines = [
        "# 薄弱点清单",
        "",
        f"> 自动生成：{data['generated_at']}｜口径：知识地图状态 + 错题本记录 + 复习遗忘。",        "> 修改源文件后重跑：`python 05-工具\\薄弱点.py --out 05-工具\\薄弱点清单.md`。",
        "",
        "## 优先补强",
        "",
        "| 排名 | 章节 | 状态 | 错题 | 主要错因 | 分数 | 下一步 |",
        "|---|---|---|---|---|---|---|",
    ]
    for item in data["top"]:
        lines.append(
            f"| {item['rank']} | {item['chapter']} | {item['status']} | {item['errors']} | "
            f"{item['main_label'] or '—'} | {item['score']} | {item['action']} |"
        )
    if not data["top"]:
        lines.append("| — | 暂无章节数据 | — | — | — | — | 先补知识地图 |")

    lines += ["", "## 错题明细", ""]
    if data["total_errors"]:
        lines += ["| 日期 | 来源 | 题目一句话 | 错因 | 正确入口 | 提醒 |", "|---|---|---|---|---|---|"]
        rows, _ = parse_errors()
        for row in rows:
            code = row["code"] if row["code"] in ERROR_LABEL else "—"
            label = ERROR_LABEL.get(code, "")
            lines.append(
                f"| {row['date']} | {row['source'] or '—'} | {row['title'] or '—'} | "
                f"{code} {label} | {row['entry'] or '—'} | {row['reminder'] or '—'} |"
            )
    else:
        lines.append("错题本记录表还是空的。做错题后让 AI 诊断一次，会自动追加。")

    if data["unmatched_errors"]:
        lines += ["", "## 未归章错题", ""]
        for row in data["unmatched_errors"]:
            lines.append(f"- {row['date']}｜{row['title']}｜{row['source'] or '来源未填'}")

    lines += ["", "## 复习遗忘最多的知识点", ""]
    if data["lapses"]:
        lines += ["| 知识点 | 遗忘次数 | ease |", "|---|---|---|"]
        for row in data["lapses"]:
            lines.append(f"| {row['topic']} | {row['lapses']} | {row['ease']:.2f} |")
    else:
        lines.append("暂无复习遗忘记录（复习台账为空，或还没有评过 again）。")

    lines += [
        "",
        "## 使用规则",
        "",
        "1. 只补排名前 3，不一次补十章。",
        "2. 先补「未学」的章节；「学过」的章节按错题入口补，不重看整本书。",
        "3. 错题按当天 → 第 3 天 → 第 7 天 → 第 21 天重做，勾选在错题本记录表最后一列。",
        "4. 补完一章抽 5 题，正确率 ≥80% 才把知识地图状态改成「能讲」。",
        "",
    ]
    return "\n".join(lines)


def use_subject(name: str) -> None:
    global MAP, WRONG, _SUBJECT
    for subject in _CFG["subjects"]:
        if name in {subject["name"], subject["id"], subject["dir"]}:
            _SUBJECT = subject
            MAP = ROOT / subject["dir"] / "知识地图.md"
            WRONG = ROOT / subject["wrong_book"]
            return
    raise SystemExit(f"工作台配置里没有这个科目：{name}")


def main() -> None:
    ap = argparse.ArgumentParser(description="学习工作台 · 薄弱点清单")
    ap.add_argument("--out", default=None, help="输出文件（.md 或 .json）")
    ap.add_argument("--date", default=None, help="按指定日期生成，格式 YYYY-MM-DD")
    ap.add_argument("--subject", default=None, help="科目名/ID/目录，默认取配置里的第一个")
    ap.add_argument("--quiet", action="store_true", help="不打印写出提示")
    args = ap.parse_args()
    if args.subject:
        use_subject(args.subject)

    today = date.fromisoformat(args.date) if args.date else date.today()
    data = build(today)
    if args.out:
        out = Path(args.out).expanduser()
        if not out.is_absolute():
            out = (Path.cwd() / out).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        if out.suffix.lower() == ".json":
            text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        else:
            text = render_markdown(data) + "\n"
        tmp = out.with_suffix(out.suffix + ".tmp")
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(out)
        if not args.quiet:
            print(f"已写出：{out}")
    else:
        print(json.dumps(data, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
