"""错题重做队列 1.0（Quizlet / Anki 式：按当天 → 3 → 7 → 21 天推题）。

事实源：工作台配置里主科目的错题本（默认 01-专业课/错题本.md）的「## 记录表」小节。
状态文件：同目录 错题复习.json（记录每次打勾的日期，便于算下次到期）。
旧版没有 工作台配置.json 时，自动回退到 01-自动控制原理/错题本.md。

规则：
  - 记录表每行最后是「复习（1/2/3/4）」勾选格 ☐☐☐☐。
  - 节奏：当天记完，隔 1 天第 1 次、再隔 2 天、再隔 4 天、再隔 14 天（合计约 21 天）。
  - 间隔从「上一次实际复习日」算，所以晚做几天不会立刻又到期。
  - tick 一次 = 记一次复习：填一格 ☑，同时把今天写进状态文件。
  - 四格填满 = 这道错题过关，不再出现在 due 里。

用法：
  python 错题重做.py due          # 今天该重做的题
  python 错题重做.py list         # 全部错题与进度
  python 错题重做.py tick 2       # 给 due 列表里第 2 条打勾
  python 错题重做.py tick 2 --date 2026-11-28   # 补记（昨天做的）
  python 错题重做.py remove --key <12位sha1>    # 按面板 key 删除一道错题
  python 错题重做.py remove --title "标题"      # 按标题删除一道错题
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import 工作台配置 as wbcfg  # noqa: E402

NOTE = wbcfg.wrong_book()
STATE = HERE / "错题复习.json"
STEPS = [1, 3, 7, 21]      # 名义日程，用于文案
GAPS = [1, 2, 4, 14]       # 实际间隔：按上次复习日往后推
SECTION = "## 记录表"
BOXES = "☐☑"


def pad(s, width):
    """按显示宽度补空格（中文按 2 格算），让表格对齐。"""
    import unicodedata
    w = sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in s)
    return s + " " * max(0, width - w)


def load_state():
    if STATE.exists():
        try:
            data = json.loads(STATE.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("items"), dict):
                return data
        except Exception:
            pass
    return {"version": 1, "items": {}}


def save_state(state):
    STATE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def key_of(day, title):
    return hashlib.sha1(f"{day}|{title}".encode("utf-8")).hexdigest()[:12]


def parse_note():
    """返回 (记录表行列表, 行号列表)。每条：date, title, cells, line_no。"""
    if not NOTE.exists():
        return []
    lines = NOTE.read_text(encoding="utf-8").splitlines()
    inside = False
    rows = []
    for i, line in enumerate(lines):
        s = line.strip()
        if s.startswith("## "):
            inside = s == SECTION
            continue
        if not inside or not s.startswith("|"):
            continue
        cells = [c.strip() for c in s.strip("|").split("|")]
        if len(cells) < 7:
            continue
        d = cells[0]
        if not d or d == "日期" or set(d) <= {"-", " ", ":"}:
            continue
        try:
            date.fromisoformat(d)
        except ValueError:
            continue
        rows.append({"date": d, "title": cells[2], "cells": cells, "line_no": i})
    return rows


def merged(rows, state):
    """把 md 行与状态合并，补上新出现的错题。"""
    out = []
    for r in rows:
        k = key_of(r["date"], r["title"])
        item = state["items"].setdefault(k, {"title": r["title"], "date": r["date"], "ticks": []})
        item["title"] = r["title"]
        item["date"] = r["date"]
        item.setdefault("ticks", [])
        done = len(item["ticks"])
        if done >= len(GAPS):
            nxt = None
        else:
            base = date.fromisoformat(item["ticks"][-1]) if item["ticks"] else date.fromisoformat(r["date"])
            nxt = base + timedelta(days=GAPS[done])
        out.append({**r, "key": k, "ticks": item["ticks"], "next": nxt})
    return out


def write_boxes(row, ticks):
    """把记录表该行的勾选格改成 ☑×n + ☐×(4−n)。"""
    lines = NOTE.read_text(encoding="utf-8").splitlines()
    cells = row["cells"]
    n = min(len(ticks), len(STEPS))
    cells[-1] = "☑" * n + "☐" * (len(STEPS) - n)
    lines[row["line_no"]] = "| " + " | ".join(cells) + " |"
    NOTE.write_text("\n".join(lines) + "\n", encoding="utf-8")


def cmd_due(state):
    items = merged(parse_note(), state)
    if not items:
        print("记录表里还没有错题。做题错了就在「## 记录表」添一行，日期写当天。")
        return
    today = date.today()
    dued = [it for it in items if it["next"] and it["next"] <= today]
    dued.sort(key=lambda x: (x["next"], x["date"]))
    if not dued:
        pend = sorted((it["next"], it) for it in items if it["next"])
        print("今天没有要重做的错题。")
        if pend:
            d, it = pend[0]
            print(f"最近一道：{it['title']} → {d}（{(d - today).days} 天后）")
        fin = sum(1 for it in items if not it["next"])
        if fin:
            print(f"已过关 {fin} 道。")
        return
    print(f"今天该重做 {len(dued)} 道（第 1/3/7/21 天节奏）：")
    for i, it in enumerate(dued, 1):
        late = (today - it["next"]).days
        tag = f"逾期 {late} 天" if late > 0 else "今天"
        round_no = len(it["ticks"]) + 1
        print(f"  {i}. [{tag}] {it['title']}（{it['date']} 记录，错因 {it['cells'][3]}，第 {round_no} 次复习）")
        print(f"     先做：{it['cells'][4]}｜提醒：{it['cells'][5]}")
    print("\n做完一道就 tick 掉：python 错题重做.py tick <序号>")


def cmd_remove(state, key, title):
    rows = parse_note()
    hit = None
    for r in rows:
        k = key_of(r["date"], r["title"])
        if key and k == key:
            hit = (r, k)
            break
        if not key and title and r["title"] == title:
            hit = (r, k)
            break
    if not hit:
        print("找不到要删除的错题；记录表可能已经刷新，请重新打开面板。")
        sys.exit(1)
    r, k = hit
    lines = NOTE.read_text(encoding="utf-8").splitlines()
    if r["line_no"] < 0 or r["line_no"] >= len(lines):
        print("记录行位置失效，请刷新看板后重试。")
        sys.exit(1)
    del lines[r["line_no"]]
    NOTE.write_text("\n".join(lines) + "\n", encoding="utf-8")
    state.get("items", {}).pop(k, None)
    save_state(state)
    print(f"已删除错题「{r['title']}」（{r['date']}）。")


def cmd_list(state):
    items = merged(parse_note(), state)
    if not items:
        print("记录表里还没有错题。")
        return
    print(f"{pad('日期', 12)}{pad('进度', 12)}{pad('下次', 12)}题目")
    for it in sorted(items, key=lambda x: x["date"]):
        n = len(it["ticks"])
        prog = ("☑" * n + "☐" * (4 - n)) if n < 4 else "已过关"
        nxt = it["next"].isoformat() if it["next"] else "—"
        print(f"{pad(it['date'], 12)}{pad(prog, 12)}{pad(nxt, 12)}{it['title']}")
    print(f"\n共 {len(items)} 道，已过关 {sum(1 for it in items if not it['next'])} 道。")


def cmd_tick(state, idx, when):
    items = merged(parse_note(), state)
    today = date.fromisoformat(when) if when else date.today()
    dued = [it for it in items if it["next"] and it["next"] <= today]
    dued.sort(key=lambda x: (x["next"], x["date"]))
    if not dued:
        print("今天没有到期错题，不用打勾。")
        return
    if not 1 <= idx <= len(dued):
        print(f"序号超出范围：今天只有 {len(dued)} 道，用 1–{len(dued)}。")
        sys.exit(1)
    it = dued[idx - 1]
    it["ticks"].append(today.isoformat())
    save_state(state)
    write_boxes(it, it["ticks"])
    n = len(it["ticks"])
    if n >= len(STEPS):
        print(f"「{it['title']}」四轮复习完成，过关。把提醒抄到考前那张 A4 上。")
    else:
        nxt = today + timedelta(days=GAPS[n])
        print(f"「{it['title']}」已记第 {n} 次，下次 {nxt}（{GAPS[n]} 天后）。")


def main():
    ap = argparse.ArgumentParser(description="学习工作台 · 错题重做队列")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("due")
    sub.add_parser("list")
    p_remove = sub.add_parser("remove")
    p_remove.add_argument("--key", default="", help="面板用的稳定键（日期+标题哈希）")
    p_remove.add_argument("--title", default="", help="按题目标题删除")
    p_tick = sub.add_parser("tick")
    p_tick.add_argument("index", type=int)
    p_tick.add_argument("--date", default=None)
    args = ap.parse_args()
    if not args.cmd:
        print(__doc__)
        return
    state = load_state()
    if args.cmd == "due":
        cmd_due(state)
    elif args.cmd == "list":
        cmd_list(state)
    elif args.cmd == "remove":
        cmd_remove(state, args.key, args.title)
    else:
        cmd_tick(state, args.index, args.date)


if __name__ == "__main__":
    main()

