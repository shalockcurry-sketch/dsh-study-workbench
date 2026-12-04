"""学习打卡 1.1（Duolingo 式连续天数 + GitHub 式热力图 + 休息日保护 + 按科目记时）。

数据文件：
  打卡记录.csv   date, subject, minutes, tasks, note, kind   （kind: study / rest）
  打卡配置.json  {"goal_min": 60, "rest_per_month": 2}

规则：
  - 打卡 = 当天有 study 记录；连续天数（streak）= 连续有 study 或 rest 的天数。
  - 今天还没打卡时，streak 仍按「到昨天为止」计算，并提示今天别断。
  - 休息日（rest）只保连续，不算学习日；每月最多 2 天，且不能连休两天。
  - subject 用来区分长期/冲刺科目：长期科目看本周时长，冲刺科目看每日配额。
    不写 --subject 时记为「综合」。
  - 热力图字符：██ 达标  ▓▓ 学了但没到目标  ·· 休息日  留空 没记录

用法：
  python 打卡.py done --min 45 --tasks 3 --subject "自动控制原理"
  python 打卡.py rest
  python 打卡.py streak
  python 打卡.py heatmap --weeks 12
  python 打卡.py stats
  python 打卡.py goal --set 45
"""
from __future__ import annotations

import argparse
import csv
import json
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
CSV_PATH = HERE / "打卡记录.csv"
CFG_PATH = HERE / "打卡配置.json"
FIELDS = ["date", "subject", "minutes", "tasks", "note", "kind"]
DEFAULT_GOAL = 60
DEFAULT_SUBJECT = "综合"


def load_cfg():
    cfg = {"goal_min": DEFAULT_GOAL, "rest_per_month": 2}
    if CFG_PATH.exists():
        try:
            cfg.update(json.loads(CFG_PATH.read_text(encoding="utf-8")))
        except Exception:
            pass
    return cfg


def save_cfg(cfg):
    CFG_PATH.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")


def load():
    """返回 {date|subject: row}；旧版没有 subject 列时记为「综合」。"""
    if not CSV_PATH.exists():
        return {}
    out = {}
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            d = (r.get("date") or "").strip()
            if not d:
                continue
            try:
                date.fromisoformat(d)
            except ValueError:
                continue
            subject = (r.get("subject") or DEFAULT_SUBJECT).strip() or DEFAULT_SUBJECT
            kind = (r.get("kind") or "study").strip() or "study"
            out[f"{d}|{subject}"] = {
                "date": d,
                "subject": subject,
                "minutes": int(float(r.get("minutes") or 0)),
                "tasks": int(float(r.get("tasks") or 0)),
                "note": r.get("note") or "",
                "kind": kind,
            }
    return out


def save(rows):
    tmp = CSV_PATH.with_suffix(".csv.tmp")
    with tmp.open("w", encoding="utf-8-sig", newline="") as f:
        w = csv.DictWriter(f, fieldnames=FIELDS)
        w.writeheader()
        for k in sorted(rows, key=lambda x: (rows[x]["date"], rows[x]["subject"])):
            w.writerow({f: rows[k].get(f, "") for f in FIELDS})
    tmp.replace(CSV_PATH)


def study_dates(rows):
    return {r["date"] for r in rows.values() if r["kind"] == "study"}


def streak(rows, today=None):
    """返回（当前连续天数, 最长连续天数, 今天是否已打卡）。"""
    today = today or date.today()
    alive = {r["date"] for r in rows.values() if r["kind"] in ("study", "rest")}
    cur = 0
    probe = today if today.isoformat() in alive else today - timedelta(days=1)
    while probe.isoformat() in alive:
        cur += 1
        probe -= timedelta(days=1)
    best = 0
    run = 0
    prev = None
    for d in sorted(alive):
        cur_d = date.fromisoformat(d)
        if prev is not None and (cur_d - prev).days == 1:
            run += 1
        else:
            run = 1
        best = max(best, run)
        prev = cur_d
    return cur, best, today.isoformat() in study_dates(rows)


def cmd_done(args, rows):
    today = date.today().isoformat()
    subject = (args.subject or DEFAULT_SUBJECT).strip() or DEFAULT_SUBJECT
    key = f"{today}|{subject}"
    r = rows.get(key) or {"date": today, "subject": subject, "minutes": 0, "tasks": 0, "note": "", "kind": "study"}
    r["kind"] = "study"
    if args.min:
        r["minutes"] = r["minutes"] + args.min if r["minutes"] else args.min
    if args.tasks:
        r["tasks"] = r["tasks"] + args.tasks if r["tasks"] else args.tasks
    if args.note:
        r["note"] = (r["note"] + "；" if r["note"] else "") + args.note
    rows[key] = r
    save(rows)
    cur, best, _ = streak(rows)
    cfg = load_cfg()
    goal = cfg["goal_min"]
    day_total = sum(x["minutes"] for x in rows.values() if x["date"] == today and x["kind"] == "study")
    pct = min(100, round(day_total / goal * 100)) if goal else 100
    print(f"已打卡：{subject} {r['minutes']} 分钟；今天合计 {day_total} / 目标 {goal}（{pct}%），累计 {r['tasks']} 项任务")
    print(f"连续 {cur} 天（最长 {best} 天）" + ("，已达 7 天，习惯正在成形" if cur == 7 else ""))


def cmd_rest(rows):
    today = date.today()
    cfg = load_cfg()
    month_prefix = today.strftime("%Y-%m")
    used = [r for r in rows.values() if r["kind"] == "rest" and r["date"].startswith(month_prefix)]
    if any(r["date"] == today.isoformat() and r["kind"] == "rest" for r in rows.values()):
        print("今天已经记为休息日了，不用重复记。")
        return
    if len(used) >= cfg["rest_per_month"]:
        print(f"本月已用 {len(used)} 个休息日（上限 {cfg['rest_per_month']}），不再加。")
        return
    y = (today - timedelta(days=1)).isoformat()
    if any(r["date"] == y and r["kind"] == "rest" for r in rows.values()):
        print("昨天已经休息过了，不能连休两天。今天哪怕只学 20 分钟也算打卡。")
        return
    key = f"{today.isoformat()}|{DEFAULT_SUBJECT}"
    rows[key] = {"date": today.isoformat(), "subject": DEFAULT_SUBJECT, "minutes": 0, "tasks": 0, "note": "休息日", "kind": "rest"}
    save(rows)
    cur, _, _ = streak(rows)
    print(f"已记为休息日（本月 {len(used) + 1}/{cfg['rest_per_month']}）：连续 {cur} 天保住，明天继续。")


def cmd_streak(rows):
    cfg = load_cfg()
    goal = cfg["goal_min"]
    cur, best, done_today = streak(rows)
    today = date.today().isoformat()
    today_min = sum(r["minutes"] for r in rows.values() if r["date"] == today and r["kind"] == "study")
    is_rest = any(r["date"] == today and r["kind"] == "rest" for r in rows.values())
    if is_rest:
        print(f"今天是休息日（不打断连续）。连续 {cur} 天，明天恢复。")
    elif today_min and done_today:
        print(f"今天已打卡：{today_min} 分钟 / 目标 {goal}（{min(100, round(today_min / goal * 100))}%）")
    else:
        print(f"今天还没打卡。连续 {cur} 天，今天再学 {goal} 分钟就续上；不续就归零。")
    print(f"连续 {cur} 天｜最长 {best} 天｜累计学习 {len(study_dates(rows))} 天")
    if not rows:
        print("还没有记录：第一次打卡用 python 打卡.py done --min 45")


def cmd_heatmap(weeks, rows):
    cfg = load_cfg()
    goal = cfg["goal_min"]
    today = date.today()
    monday = today - timedelta(days=today.weekday())
    start = monday - timedelta(weeks=weeks - 1)
    day = {}
    for r in rows.values():
        d = r["date"]
        slot = day.setdefault(d, {"min": 0, "rest": False, "study": False})
        if r["kind"] == "rest":
            slot["rest"] = True
        else:
            slot["study"] = True
            slot["min"] += r["minutes"]
    print("最近 %d 周（██ 达标 / ▓▓ 学过未达标 / ·· 休息 / 空白 无记录）" % weeks)
    label = "一二三四五六日"
    for i, ch in enumerate(label):
        line = [ch + " "]
        for w in range(weeks):
            d = start + timedelta(weeks=w, days=i)
            if d > today:
                line.append("  ")
                continue
            slot = day.get(d.isoformat())
            if not slot:
                line.append("  ")
            elif slot["study"]:
                line.append("██" if slot["min"] >= goal else "▓▓")
            else:
                line.append("··")
        print("".join(line))
    cells = []
    last_month = None
    for w in range(weeks):
        d = start + timedelta(weeks=w)
        if d.month != last_month:
            cells.append(f"{d.month:>2}")
            last_month = d.month
        else:
            cells.append("  ")
    print(("   " + "".join(cells)).rstrip())


def cmd_stats(rows):
    cfg = load_cfg()
    goal = cfg["goal_min"]
    days = study_dates(rows)
    if not days:
        print("还没有学习记录。")
        return
    study = [r for r in rows.values() if r["kind"] == "study"]
    total_min = sum(r["minutes"] for r in study)
    total_tasks = sum(r["tasks"] for r in study)
    cur, best, _ = streak(rows)
    last30 = [date.today() - timedelta(days=i) for i in range(30)]
    per_day = {}
    for r in study:
        per_day[r["date"]] = per_day.get(r["date"], 0) + r["minutes"]
    hit = sum(1 for d in last30 if per_day.get(d.isoformat(), 0) >= goal)
    print(f"累计学习 {len(days)} 天｜{total_min} 分钟（{total_min / 60:.1f} 小时）｜{total_tasks} 项任务")
    print(f"连续 {cur} 天（最长 {best}）｜近 30 天达标 {hit}/30 天（目标 {goal} 分钟/天）")
    by_subject = {}
    for r in study:
        by_subject[r["subject"]] = by_subject.get(r["subject"], 0) + r["minutes"]
    if by_subject:
        top = sorted(by_subject.items(), key=lambda x: -x[1])[:6]
        print("按科目：" + "，".join(f"{k} {v} 分钟" for k, v in top))
    by_month = {}
    for d in days:
        by_month[d[:7]] = by_month.get(d[:7], 0) + 1
    print("按月：" + "，".join(f"{m} {n} 天" for m, n in sorted(by_month.items())))


def cmd_goal(arg):
    cfg = load_cfg()
    try:
        n = int(arg)
    except (TypeError, ValueError):
        print(f"当前目标：{cfg['goal_min']} 分钟/天，休息日上限 {cfg['rest_per_month']}/月")
        return
    cfg["goal_min"] = max(10, n)
    save_cfg(cfg)
    print(f"目标已设为 {cfg['goal_min']} 分钟/天")


def main():
    ap = argparse.ArgumentParser(description="控制学习工作台 · 学习打卡")
    sub = ap.add_subparsers(dest="cmd")
    p_done = sub.add_parser("done")
    p_done.add_argument("--min", type=int, default=0)
    p_done.add_argument("--tasks", type=int, default=0)
    p_done.add_argument("--note", default="")
    p_done.add_argument("--subject", default=DEFAULT_SUBJECT)
    sub.add_parser("rest")
    sub.add_parser("streak")
    p_heat = sub.add_parser("heatmap"); p_heat.add_argument("--weeks", type=int, default=12)
    sub.add_parser("stats")
    p_goal = sub.add_parser("goal"); p_goal.add_argument("--set", dest="set_goal")
    args = ap.parse_args()
    rows = load()
    if not args.cmd:
        print(__doc__)
        return
    if args.cmd == "done":
        cmd_done(args, rows)
    elif args.cmd == "rest":
        cmd_rest(rows)
    elif args.cmd == "streak":
        cmd_streak(rows)
    elif args.cmd == "heatmap":
        cmd_heatmap(args.weeks, rows)
    elif args.cmd == "stats":
        cmd_stats(rows)
    else:
        cmd_goal(args.set_goal)


if __name__ == "__main__":
    main()
