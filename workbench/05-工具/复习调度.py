"""间隔复习台账 3.0（长期四档评分 / 冲刺三天轮转）。

数据文件：同目录 复习记录.csv
  列：topic, learned, stage, ease, ivl, due, reps, lapses, mode
  - mode：long=长期科目（默认），sprint=短期冲刺科目
  - long：ease 初始 2.5，下限 1.3、上限 3.0，间隔上限 240 天
  - sprint：不看 ease，按 1/1/2/3/5/7 天阶梯轮转，上限 7 天（考前靠高频重复，不靠长间隔）
  - 兼容旧版（只有 topic, learned, stage）：读入时按 long 折算

评分（Anki 同款语义，评分看「回忆质量」，不看间隔）：
  again 忘了        → 间隔归 1 天；long 扣 ease、sprint 退一档
  hard  想得很费劲  → long 间隔 ×1.2 且 ease -0.15；sprint 退一档
  good  正常想起    → long 间隔 ×ease；sprint 进一档
  easy  毫不费力    → long 间隔 ×ease×1.3 且 ease +0.15；sprint 进两档
  long 的 stage 累计成功轮次（again 不算）；sprint 的 stage 只是档位指针。

用法：
  python 复习调度.py add "二阶指标 σ/tp/ts"                 # 长期
  python 复习调度.py add "期末·第5章 频域" --mode sprint    # 冲刺
  python 复习调度.py due                 # 冲刺项排前面（更近的截止日优先）
  python 复习调度.py due --limit 40
  python 复习调度.py due --mode sprint    # 只看冲刺
  python 复习调度.py grade "二阶指标 σ/tp/ts" good
  python 复习调度.py done "二阶指标 σ/tp/ts"      # 旧命令，等同 grade good
  python 复习调度.py forecast            # 未来 14 天每天到期量
  python 复习调度.py stats               # 总览（长期/冲刺分开）
  python 复习调度.py list
  python 复习调度.py remove "二阶指标 σ/tp/ts"          # 删除一条复习项
  python 复习调度.py remove "期末·第5章 频域" --mode sprint
"""
from __future__ import annotations

import argparse
import csv
import sys
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
CSV_PATH = HERE / "复习记录.csv"
LEGACY_INTERVALS = [1, 3, 7, 14, 30, 60]
SPRINT_STEPS = [1, 1, 2, 3, 5, 7]
FIELDS = ["topic", "learned", "stage", "ease", "ivl", "due", "reps", "lapses", "mode"]
GRADES = ("again", "hard", "good", "easy")
MAX_IVL = 240
MAX_SPRINT_IVL = 7
DEFAULT_LIMIT = 25


def load():
    if not CSV_PATH.exists():
        return []
    rows = []
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            if not r.get("topic"):
                continue
            rows.append(normalize(r))
    return rows


def normalize(r):
    row = {"topic": r["topic"]}
    try:
        stage = int(r.get("stage") or 0)
    except ValueError:
        stage = 0
    row["stage"] = max(0, stage)
    try:
        learned = date.fromisoformat((r.get("learned") or "").strip())
    except ValueError:
        learned = date.today()
    row["learned"] = learned.isoformat()
    try:
        row["ease"] = float(r.get("ease") or 2.5)
    except ValueError:
        row["ease"] = 2.5
    row["ease"] = min(3.0, max(1.3, row["ease"]))
    try:
        row["ivl"] = int(float(r.get("ivl") or 0))
    except ValueError:
        row["ivl"] = 0
    if row["ivl"] <= 0:
        row["ivl"] = LEGACY_INTERVALS[min(row["stage"], len(LEGACY_INTERVALS) - 1)]
    try:
        row["due"] = date.fromisoformat((r.get("due") or "").strip()).isoformat()
    except ValueError:
        row["due"] = (learned + timedelta(days=row["ivl"])).isoformat()
    try:
        row["reps"] = int(r.get("reps") or row["stage"])
    except ValueError:
        row["reps"] = row["stage"]
    try:
        row["lapses"] = int(r.get("lapses") or 0)
    except ValueError:
        row["lapses"] = 0
    mode = (r.get("mode") or "long").strip().lower()
    row["mode"] = "sprint" if mode == "sprint" else "long"
    return row


def save(rows):
    tmp = CSV_PATH.with_suffix(".csv.tmp")
    with tmp.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        for r in sorted(rows, key=lambda x: (x["mode"] != "sprint", x["due"], x["topic"])):
            w.writerow({k: r.get(k, "") for k in FIELDS})
    tmp.replace(CSV_PATH)


def find(rows, topic):
    for r in rows:
        if r["topic"] == topic:
            return r
    return None


def due_date(row):
    try:
        return date.fromisoformat(row["due"])
    except (KeyError, ValueError):
        return date.fromisoformat(row["learned"]) + timedelta(days=int(row["ivl"]))


def mastered(row):
    if row.get("mode") == "sprint":
        return False
    return row["stage"] >= 6 and row["ivl"] >= 60


def sprint_round(row):
    """冲刺项的档位（1–6），只用于展示。"""
    return min(row["stage"] + 1, len(SPRINT_STEPS))


def apply_grade(row, g, today=None):
    today = today or date.today()
    if row.get("mode") == "sprint":
        if g == "again":
            row["stage"] = max(0, row["stage"] - 1)
            ivl = 1
            row["lapses"] += 1
        else:
            step = min(row["stage"], len(SPRINT_STEPS) - 1)
            if g == "hard":
                step = max(0, step - 1)
            elif g == "easy":
                step = min(len(SPRINT_STEPS) - 1, step + 1)
            ivl = SPRINT_STEPS[step]
            row["stage"] = min(len(SPRINT_STEPS) - 1, step + 1)
        ivl = min(MAX_SPRINT_IVL, ivl)
        row["ease"] = 2.5
        row["ivl"] = ivl
        row["reps"] += 1
        row["learned"] = today.isoformat()
        row["due"] = (today + timedelta(days=ivl)).isoformat()
        return row

    ease = row["ease"]
    ivl = row["ivl"]
    if row["reps"] == 0:
        ivl = {"again": 1, "hard": 1, "good": 1, "easy": 3}[g]
        if g == "again":
            row["lapses"] += 1
        else:
            row["stage"] += 1
    else:
        if g == "again":
            ivl = 1
            ease = max(1.3, ease - 0.20)
            row["lapses"] += 1
        elif g == "hard":
            ivl = max(1, round(ivl * 1.2))
            ease = max(1.3, ease - 0.15)
            row["stage"] += 1
        elif g == "good":
            ivl = max(1, round(ivl * ease))
            row["stage"] += 1
        else:
            ivl = max(1, round(ivl * ease * 1.3))
            ease = min(3.0, ease + 0.15)
            row["stage"] += 1
    ivl = min(MAX_IVL, ivl)
    row["ease"] = round(ease, 2)
    row["ivl"] = ivl
    row["reps"] += 1
    row["learned"] = today.isoformat()
    row["due"] = (today + timedelta(days=ivl)).isoformat()
    return row


def cmd_add(topic, mode="long"):
    rows = load()
    if find(rows, topic):
        print(f"已存在：{topic}（不重复添加）")
        return
    rows.append({
        "topic": topic, "learned": date.today().isoformat(), "stage": 0,
        "ease": 2.5, "ivl": 1, "due": (date.today() + timedelta(days=1)).isoformat(),
        "reps": 0, "lapses": 0, "mode": mode,
    })
    save(rows)
    tag = "冲刺轮转（上限 7 天）" if mode == "sprint" else "长期四档评分"
    print(f"已加入：{topic}，首轮 {date.today() + timedelta(days=1)}（{tag}）")


def cmd_grade(topic, g):
    rows = load()
    row = find(rows, topic)
    if not row:
        print(f"没找到：{topic}。先 add。")
        sys.exit(1)
    apply_grade(row, g)
    save(rows)
    if row["mode"] == "sprint":
        tag = f"下次 {row['due']}（冲刺第 {sprint_round(row)} 档，间隔 {row['ivl']} 天）"
    else:
        tag = "已掌握" if mastered(row) else f"下次 {row['due']}（间隔 {row['ivl']} 天）"
    print(f"{topic}：{g} → {tag}；累计 {row['reps']} 次，遗忘 {row['lapses']} 次")


def cmd_due(limit, mode_filter=None):
    rows = load()
    if not rows:
        print("台账为空。用 add 添加，或按 工作台配置.json 的科目手动补录。")
        return
    if mode_filter:
        rows = [r for r in rows if r["mode"] == mode_filter]
        if not rows:
            print(f"没有{'冲刺' if mode_filter == 'sprint' else '长期'}项。")
            return
    today = date.today()
    items = [(due_date(r), r) for r in rows if due_date(r) <= today]
    items.sort(key=lambda x: (x[1]["mode"] != "sprint", x[0], x[1]["topic"]))
    if not items:
        print("今天没有到期项。")
    else:
        shown = items[:limit]
        sprint_n = sum(1 for _, r in items if r["mode"] == "sprint")
        head = f"今天到期/逾期 {len(items)} 项"
        if sprint_n:
            head += f"（其中冲刺 {sprint_n} 项，排在前面）"
        if len(items) > len(shown):
            head += f"，先看前 {len(shown)} 项"
        print(head + "：")
        for d, r in shown:
            late = (today - d).days
            tag = f"逾期 {late} 天" if late > 0 else "今天"
            mark = "★" if r["lapses"] >= 3 else " "
            if r["mode"] == "sprint":
                tag = "【冲】" + tag
                extra = f"冲刺第 {sprint_round(r)} 档"
            else:
                extra = f"第 {r['stage'] + 1} 轮，间隔 {r['ivl']} 天，ease {r['ease']:.2f}"
            print(f"  {mark}[{tag}] {r['topic']}  （{extra}）")
        if len(items) > len(shown):
            print(f"  还有 {len(items) - len(shown)} 项未列，用 --limit 调整。")
    future = sorted((due_date(r), r) for r in rows if due_date(r) > today)
    if future:
        d, r = future[0]
        print(f"\n最近一项：{r['topic']} → {d}（{(d - today).days} 天后）")


def cmd_forecast(days):
    rows = load()
    if not rows:
        print("台账为空，无预测。")
        return
    today = date.today()
    buckets = {}
    overdue = 0
    overdue_sprint = 0
    for r in rows:
        d = due_date(r)
        delta = (d - today).days
        if delta <= 0:
            overdue += 1
            if r["mode"] == "sprint":
                overdue_sprint += 1
        elif delta <= days:
            buckets[delta] = buckets.get(delta, 0) + 1
    print(f"逾期 {overdue} 项" + (f"（其中冲刺 {overdue_sprint} 项，先清）" if overdue_sprint else ""))
    if not buckets:
        print(f"未来 {days} 天没有到期项。")
        return
    peak = max(buckets.values())
    print(f"未来 {days} 天到期分布（每格=1 项）：")
    for i in range(1, days + 1):
        n = buckets.get(i, 0)
        if n == 0 and i > 7:
            continue
        bar = "█" * n
        print(f"  {i:>2} 天后  {n:>2} {bar}")
    busiest = max(buckets, key=buckets.get)
    print(f"\n峰值：{busiest} 天后 {buckets[busiest]} 项" + ("（偏多，可提前 1–2 天分摊）" if buckets[busiest] > 12 else ""))


def cmd_stats():
    rows = load()
    if not rows:
        print("台账为空。")
        return
    today = date.today()
    long_rows = [r for r in rows if r["mode"] == "long"]
    sprint_rows = [r for r in rows if r["mode"] == "sprint"]
    m = sum(1 for r in long_rows if mastered(r))
    due = sum(1 for r in rows if due_date(r) <= today)
    due_sprint = sum(1 for r in sprint_rows if due_date(r) <= today)
    lapses = sum(r["lapses"] for r in rows)
    ease = (sum(r["ease"] for r in long_rows) / len(long_rows)) if long_rows else 2.5
    reps = sum(r["reps"] for r in rows)
    print(f"长期 {len(long_rows)} 个：已掌握 {m}，未掌握 {len(long_rows) - m}；冲刺 {len(sprint_rows)} 个")
    line = f"今天到期/逾期 {due} 项"
    if due_sprint:
        line += f"（冲刺 {due_sprint} 项优先）"
    if reps:
        line += f"；累计复习 {reps} 次，遗忘 {lapses} 次（遗忘率 {lapses / reps * 100:.0f}%）"
    else:
        line += "；还没有复习记录"
    print(line)
    if long_rows:
        print(f"长期平均 ease {ease:.2f}（低于 2.0 说明这批知识点偏难，可拆小一点学）")
    hard = sorted(long_rows, key=lambda r: (-r["lapses"], r["ease"]))[:3]
    if hard and hard[0]["lapses"] > 0:
        print("最该重讲的前 3 个：" + "、".join(f"{r['topic']}（遗忘 {r['lapses']} 次）" for r in hard if r["lapses"] > 0))


def pad(s, width):
    import unicodedata
    w = sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in s)
    return s + " " * max(0, width - w)


def cmd_list():
    rows = load()
    if not rows:
        print("台账为空。")
        return
    print(pad("知识点", 28) + pad("模式", 8) + pad("到期", 12) + pad("间隔", 6) + pad("ease", 6) + "轮次")
    for r in sorted(rows, key=lambda x: (x["mode"] != "sprint", x["due"])):
        if r["mode"] == "sprint":
            mode = "冲刺"
            state = f"第 {sprint_round(r)} 档"
        else:
            mode = "长期"
            state = "已掌握" if mastered(r) else f"第 {r['stage'] + 1} 轮"
        print(pad(r["topic"], 28) + pad(mode, 8) + pad(r["due"], 12) + pad(str(r["ivl"]), 6) + pad(f"{r['ease']:.2f}", 6) + state)


def cmd_remove(topic, mode=None):
    rows = load()
    if not rows:
        print("台账为空。")
        sys.exit(1)
    kept = [r for r in rows if not (r["topic"] == topic and (not mode or r["mode"] == mode))]
    if len(kept) == len(rows):
        print(f"找不到复习项「{topic}」" + (f"（{mode}）" if mode else "") + "。")
        sys.exit(1)
    save(kept)
    print(f"已删除复习项「{topic}」" + (f"（{mode}）" if mode else "") + f"，剩余 {len(kept)} 项。")


def main():
    ap = argparse.ArgumentParser(description="学习工作台 · 间隔复习 3.0（长期 / 冲刺）")
    sub = ap.add_subparsers(dest="cmd")
    p_add = sub.add_parser("add"); p_add.add_argument("topic"); p_add.add_argument("--mode", choices=["long", "sprint"], default="long")
    p_grade = sub.add_parser("grade"); p_grade.add_argument("topic"); p_grade.add_argument("grade", choices=GRADES)
    p_done = sub.add_parser("done"); p_done.add_argument("topic")
    p_due = sub.add_parser("due"); p_due.add_argument("--limit", type=int, default=DEFAULT_LIMIT); p_due.add_argument("--mode", choices=["long", "sprint"])
    p_fc = sub.add_parser("forecast"); p_fc.add_argument("--days", type=int, default=14)
    p_remove = sub.add_parser("remove"); p_remove.add_argument("topic"); p_remove.add_argument("--mode", choices=["long", "sprint"])
    sub.add_parser("stats")
    sub.add_parser("list")
    args = ap.parse_args()
    if not args.cmd:
        print(__doc__)
        return
    if args.cmd == "add":
        cmd_add(args.topic, args.mode)
    elif args.cmd == "grade":
        cmd_grade(args.topic, args.grade)
    elif args.cmd == "done":
        cmd_grade(args.topic, "good")
    elif args.cmd == "due":
        cmd_due(args.limit, args.mode)
    elif args.cmd == "forecast":
        cmd_forecast(args.days)
    elif args.cmd == "remove":
        cmd_remove(args.topic, args.mode)
    elif args.cmd == "stats":
        cmd_stats()
    else:
        cmd_list()


if __name__ == "__main__":
    main()
