#!/usr/bin/env python3
"""看板数据 1.0：把工作台各台账聚合成一份 JSON，供 DSH 插件面板直接渲染。

只读：不写任何学习记录，只在 --out 指定的位置生成看板数据文件。
口径与命令行脚本完全一致（直接 import 同目录的 科目.py / 复习调度.py / 打卡.py / 错题重做.py）。

用法：
  python 看板数据.py                         # 打印 JSON
  python 看板数据.py --out 看板数据.json      # 写文件（DSH 面板走这条）
  python 看板数据.py --date 2026-12-01        # 按指定日期试算（排障用）
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import math
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
DATA_FILE = HERE / "看板数据.json"

# 与 brief.mjs / 00-规划\学习总规划.md 保持同步
PHASES = [
    {"id": "P0", "from": "2026-11-01", "to": "2027-01-31", "name": "地基", "topic": "数学课学扎实 + 自控入门 + Python 上手"},
    {"id": "P1", "from": "2027-02-01", "to": "2027-06-30", "name": "铺开", "topic": "数学一第一轮 + 自控 5–8 章 + 英语词汇"},
    {"id": "P2", "from": "2027-07-01", "to": "2027-08-31", "name": "加速", "topic": "数学强化启动 + 自控二轮 + 真题初探"},
    {"id": "P3", "from": "2027-09-01", "to": "2028-01-31", "name": "定型", "topic": "专业课二轮 + 数学强化完 + 英语真题"},
    {"id": "P4", "from": "2028-02-01", "to": "2028-06-30", "name": "收敛", "topic": "定校 + 专业课三轮 + 政治启动"},
    {"id": "P5", "from": "2028-07-01", "to": "2028-08-31", "name": "冲刺", "topic": "全科强化 + 成套模考"},
    {"id": "P6", "from": "2028-09-01", "to": "2028-12-31", "name": "决战", "topic": "报名 + 冲刺 + 初试"},
    {"id": "P7", "from": "2029-01-01", "to": "2029-05-31", "name": "复试", "topic": "复试 + 调剂预案"},
]
EXAM = "2028-12-23"  # 12 月第三个周末惯例，官方日期以目标校招生目录为准
WEEKDAY = "一二三四五六日"


def load_module(filename: str):
    """按文件路径加载同目录脚本（文件名含中文，不能用普通 import）。"""
    path = HERE / filename
    spec = importlib.util.spec_from_file_location(f"cwb_{path.stem}", path)
    if spec is None or spec.loader is None:
        raise ImportError(f"无法加载 {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def diff_days(a: str, b: str) -> int:
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def build_phase(today: date) -> dict | None:
    iso = today.isoformat()
    for i, p in enumerate(PHASES):
        if p["from"] <= iso <= p["to"]:
            total = diff_days(p["from"], p["to"]) + 1
            done = diff_days(p["from"], iso) + 1
            nxt = PHASES[i + 1] if i + 1 < len(PHASES) else None
            return {
                "id": p["id"], "name": p["name"], "topic": p["topic"],
                "from": p["from"], "to": p["to"],
                "day": done, "total": total, "pct": round(done / total * 100) if total else 0,
                "next": ({"id": nxt["id"], "name": nxt["name"], "from": nxt["from"],
                          "in_days": diff_days(iso, nxt["from"])} if nxt else None),
            }
    return None


def build_checkin(today: date) -> dict:
    ck = load_module("打卡.py")
    rows = ck.load()
    cfg = ck.load_cfg()
    goal = int(cfg.get("goal_min") or ck.DEFAULT_GOAL)
    cur, best, done_today = ck.streak(rows, today)
    today_iso = today.isoformat()

    per_day: dict[str, dict] = {}
    per_subject: dict[str, int] = {}
    for r in rows.values():
        d = r["date"]
        slot = per_day.setdefault(d, {"min": 0, "study": False, "rest": False})
        if r["kind"] == "rest":
            slot["rest"] = True
        else:
            slot["study"] = True
            slot["min"] += int(r["minutes"] or 0)
            per_subject[r["subject"]] = per_subject.get(r["subject"], 0) + int(r["minutes"] or 0)

    today_min = per_day.get(today_iso, {}).get("min", 0)
    is_rest = bool(per_day.get(today_iso, {}).get("rest")) and not per_day.get(today_iso, {}).get("study")
    last30 = [today - timedelta(days=i) for i in range(30)]
    hit30 = sum(1 for d in last30 if per_day.get(d.isoformat(), {}).get("min", 0) >= goal)

    # 12 周热力图，按周一到周日分列
    monday = today - timedelta(days=today.weekday())
    start = monday - timedelta(weeks=11)
    weeks = []
    for w in range(12):
        col = []
        for i in range(7):
            d = start + timedelta(weeks=w, days=i)
            if d > today:
                col.append({"date": d.isoformat(), "level": -1, "minutes": 0})
                continue
            slot = per_day.get(d.isoformat())
            if not slot:
                level = 0
            elif slot["rest"] and not slot["study"]:
                level = 1
            elif slot["min"] >= goal:
                level = 3
            else:
                level = 2
            col.append({"date": d.isoformat(), "level": level, "minutes": slot["min"] if slot else 0})
        weeks.append(col)

    return {
        "streak": cur, "best": best, "done_today": done_today,
        "today_minutes": today_min, "goal": goal,
        "is_rest": is_rest,
        "day_pct": min(100, round(today_min / goal * 100)) if goal else 100,
        "days_total": len({r["date"] for r in rows.values() if r["kind"] == "study"}),
        "hit30": hit30,
        "weeks": weeks,
        "by_subject": [
            {"name": k, "minutes": v}
            for k, v in sorted(per_subject.items(), key=lambda kv: -kv[1])[:6]
        ],
    }


def build_review(today: date) -> dict:
    rv = load_module("复习调度.py")
    rows = rv.load()
    long_rows = [r for r in rows if r["mode"] == "long"]
    sprint_rows = [r for r in rows if r["mode"] == "sprint"]
    due_rows = [r for r in rows if rv.due_date(r) <= today]
    due_rows.sort(key=lambda r: (r["mode"] != "sprint", rv.due_date(r), r["topic"]))
    due_long = sum(1 for r in due_rows if r["mode"] == "long")
    due_sprint = len(due_rows) - due_long
    reps = sum(r["reps"] for r in rows)
    lapses = sum(r["lapses"] for r in rows)
    long_reps = sum(r["reps"] for r in long_rows)
    long_lapses = sum(r["lapses"] for r in long_rows)
    ease = (sum(r["ease"] for r in long_rows) / len(long_rows)) if long_rows else 2.5
    weak = [r for r in sorted(long_rows, key=lambda r: (-r["lapses"], r["ease"])) if r["lapses"] > 0][:3]

    items = []
    for r in due_rows[:8]:
        d = rv.due_date(r)
        late = (today - d).days
        items.append({
            "topic": r["topic"], "mode": r["mode"], "due": r["due"], "late": max(0, late),
            "stage": rv.sprint_round(r) if r["mode"] == "sprint" else r["stage"] + 1,
            "ivl": r["ivl"], "ease": round(r["ease"], 2), "lapses": r["lapses"],
        })
    all_rows = []
    for r in sorted(rows, key=lambda x: (x["mode"] != "sprint", rv.due_date(x), x["topic"])):
        d = rv.due_date(r)
        all_rows.append({
            "topic": r["topic"], "mode": r["mode"], "due": d.isoformat(),
            "stage": rv.sprint_round(r) if r["mode"] == "sprint" else r["stage"] + 1,
            "ivl": r["ivl"], "ease": round(r["ease"], 2), "lapses": r["lapses"],
        })
    future = sorted((rv.due_date(r), r) for r in rows if rv.due_date(r) > today)
    next_item = None
    if future:
        d, r = future[0]
        next_item = {"topic": r["topic"], "due": d.isoformat(), "in_days": (d - today).days}

    return {
        "total": len(rows), "long": len(long_rows), "sprint": len(sprint_rows),
        "due": len(due_rows), "due_long": due_long, "due_sprint": due_sprint,
        "mastered": sum(1 for r in long_rows if rv.mastered(r)),
        "avg_ease": round(ease, 2), "reps": reps, "lapses": lapses,
        "forget_rate": round(long_lapses / long_reps * 100) if long_reps else 0,
        "items": items, "more": max(0, len(due_rows) - len(items)),
        "all": all_rows, "all_total": len(all_rows),
        "next": next_item,
        "weak": [{"topic": r["topic"], "lapses": r["lapses"]} for r in weak],
        "empty": not rows,
    }


def build_wrong(today: date) -> dict:
    wt = load_module("错题重做.py")
    items = wt.merged(wt.parse_note(), wt.load_state())
    dued = [it for it in items if it["next"] and it["next"] <= today]
    dued.sort(key=lambda it: (it["next"], it["date"]))
    future = sorted((it["next"], it) for it in items if it["next"] and it["next"] > today)
    next_item = None
    if future:
        d, it = future[0]
        next_item = {"title": it["title"], "due": d.isoformat(), "in_days": (d - today).days}

    rows = []
    for it in dued[:6]:
        cells = it.get("cells") or ["", "", "", "", "", ""]
        rows.append({
            "title": it["title"], "date": it["date"], "next": it["next"].isoformat(),
            "late": max(0, (today - it["next"]).days),
            "round": len(it["ticks"]) + 1,
            "reason": cells[3] if len(cells) > 3 else "",
            "first": cells[4] if len(cells) > 4 else "",
            "key": it.get("key") or "",
        })
    all_rows = []
    for it in sorted(items, key=lambda x: (x["date"], x["title"]), reverse=True):
        cells = it.get("cells") or ["", "", "", "", "", ""]
        all_rows.append({
            "title": it["title"], "date": it["date"],
            "next": it["next"].isoformat() if it["next"] else "",
            "round": len(it["ticks"]) + 1,
            "passed": not it["next"],
            "reason": cells[3] if len(cells) > 3 else "",
            "first": cells[4] if len(cells) > 4 else "",
            "key": it.get("key") or "",
        })
    return {
        "total": len(items), "due": len(dued),
        "passed": sum(1 for it in items if not it["next"]),
        "items": rows, "more": max(0, len(dued) - len(rows)),
        "all": all_rows, "all_total": len(all_rows),
        "next": next_item,
        "empty": not items,
    }


def build_subjects(today: date) -> dict:
    sj = load_module("科目.py")
    cfg = sj.load()
    if not cfg:
        return {"long": [], "sprint": [], "missing": True}
    week = sj.week_minutes_by_subject()
    longs = []
    for s in cfg.get("long", []):
        target = float(s.get("hours_per_week") or 0)
        minutes = int(week.get(s.get("name"), 0))
        longs.append({
            "name": s.get("name"), "hours_per_week": target,
            "minutes_week": minutes, "hours_week": round(minutes / 60, 1),
            "pct": min(100, round(minutes / 60 / target * 100)) if target else 0,
            "paused": bool(s.get("paused")),
            "note": s.get("note", ""),
        })
    sprints = []
    for s in cfg.get("sprint", []):
        m = sj.sprint_math(s, today) or {}
        total = int(m.get("total") or 0)
        done = int(m.get("done") or 0)
        ended = bool(m.get("ended"))
        not_started = bool(m.get("not_started"))
        paused = bool(s.get("paused"))
        state = "已暂停" if paused else ("已结束" if ended else ("未开始" if not_started else "进行中"))
        start_in = (date.fromisoformat(s["from"]) - today).days if s.get("from") else 0
        sprints.append({
            "name": s.get("name"), "from": s.get("from"), "to": s.get("to"),
            "unit": s.get("unit", ""), "total": total, "done": done,
            "remaining": int(m.get("remaining") or 0),
            "days_left": int(m.get("days_left") or 0),
            "start_in_days": max(0, start_in),
            "total_days": int(m.get("total_days") or 0),
            "quota": 0 if paused else int(m.get("quota") or 0),
            "expected": 0 if paused else int(m.get("expected") or 0),
            "lag": 0 if paused else int(m.get("lag") or 0),
            "hours_per_day": float(s.get("hours_per_day") or 0),
            "state": state, "ended": ended, "not_started": not_started,
            "paused": paused,
            "pct": min(100, round(done / total * 100)) if total else 0,
            "note": s.get("note", ""),
        })
    return {"long": longs, "sprint": sprints, "missing": False}


def build_switches() -> dict:
    path = HERE / "插件开关.yaml"
    total, on = 0, 0
    if path.exists():
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
            in_features = False
            for line in lines:
                if line.strip() == "features:":
                    in_features = True
                    continue
                if in_features and line and not line.startswith(" "):
                    in_features = False
                if in_features and line.startswith("    on:"):
                    total += 1
                    if line.split(":", 1)[1].strip() == "true":
                        on += 1
        except Exception:
            pass
    return {"on": on, "total": total, "known": total > 0}


def build_weak_points(today: date) -> dict:
    """知识地图 + 错题本 + 复习记录合成的薄弱点清单。"""
    try:
        mod = load_module("薄弱点.py")
        data = mod.build(today)
        return {
            "date": data.get("date"),
            "top": data.get("top", []),
            "total_errors": data.get("total_errors", 0),
            "lapses": data.get("lapses", []),
            "generated_at": data.get("generated_at"),
        }
    except Exception as exc:
        return {"top": [], "total_errors": 0, "lapses": [], "error": str(exc)}


def build(today: date) -> dict:
    phase = build_phase(today)
    warnings = []
    if not phase:
        warnings.append("不在 P0–P7 区间内，规划表可能需要更新")
    if not (HERE / "科目配置.json").exists():
        warnings.append("没有 科目配置.json，先跑 python 05-工具\\科目.py init")
    if not (HERE / "打卡记录.csv").exists():
        warnings.append("还没有打卡记录")
    return {
        "ok": True,
        "version": 1,
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "date": today.isoformat(),
        "weekday": WEEKDAY[today.weekday()],
        "phase": phase,
        "exam": {"date": EXAM, "days": diff_days(today.isoformat(), EXAM)},
        "checkin": build_checkin(today),
        "review": build_review(today),
        "wrong": build_wrong(today),
        "weak_points": build_weak_points(today),
        "subjects": build_subjects(today),
        "switches": build_switches(),
        "warnings": warnings,
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="控制学习工作台 · 看板数据聚合")
    ap.add_argument("--out", default=None, help="输出 JSON 文件（默认打印到 stdout）")
    ap.add_argument("--date", default=None, help="按指定日期试算，格式 YYYY-MM-DD")
    ap.add_argument("--quiet", action="store_true", help="写文件时只输出 OK")
    args = ap.parse_args()

    today = date.fromisoformat(args.date) if args.date else date.today()
    data = build(today)
    text = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    if args.out:
        out = Path(args.out).expanduser()
        if not out.is_absolute():
            out = (Path.cwd() / out).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        tmp = out.with_suffix(out.suffix + ".tmp")
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(out)
        if args.quiet:
            print("OK")
        else:
            print(f"已写出：{out}（{len(text.encode('utf-8'))} 字节）")
    else:
        print(text, end="")


if __name__ == "__main__":
    main()
