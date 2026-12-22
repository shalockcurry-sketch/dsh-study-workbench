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
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
DATA_FILE = HERE / "看板数据.json"

WEEKDAY = "一二三四五六日"


def read_json(name: str):
    path = HERE / name
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def valid_day(text) -> date | None:
    try:
        return date.fromisoformat(str(text or "").strip()[:10])
    except Exception:
        return None


def active_plans(cfg) -> list[dict]:
    """只把规划配置里 state=active 且起止合法的计划视为当前任务。"""
    if not isinstance(cfg, dict):
        return []
    out = []
    for raw in cfg.get("plans") or []:
        if not isinstance(raw, dict) or str(raw.get("state") or "") != "active":
            continue
        start = valid_day(raw.get("start"))
        end = valid_day(raw.get("end"))
        if start and end and end >= start:
            out.append({**raw, "_start": start, "_end": end})
    out.sort(key=lambda p: (int(p.get("priority") or 9), p["_start"]))
    return out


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


def phase_item(ph: dict, today: date, next_ph: dict | None) -> dict | None:
    start = valid_day(ph.get("start") or ph.get("from"))
    end = valid_day(ph.get("end") or ph.get("to"))
    if not start or not end or end < start:
        return None
    iso = today.isoformat()
    total = (end - start).days + 1
    done = max(0, min(total, (today - start).days + 1))
    nxt = None
    if next_ph:
        nfrom = valid_day(next_ph.get("start") or next_ph.get("from"))
        if nfrom:
            nxt = {
                "id": next_ph.get("id") or "",
                "name": next_ph.get("name") or "",
                "from": nfrom.isoformat(),
                "in_days": (nfrom - today).days,
            }
    return {
        "id": ph.get("id") or "", "name": ph.get("name") or "",
        "topic": ph.get("topic") or "",
        "from": start.isoformat(), "to": end.isoformat(),
        "day": done, "total": total, "pct": round(done / total * 100) if total else 0,
        "next": nxt,
    }


def build_phase(today: date, plans: list[dict]) -> dict | None:
    """阶段/倒计时由进行中的计划与一键配置方案驱动；没有任务时返回空。"""
    iso = today.isoformat()
    quick_active = any(str(p.get("id") or "").startswith("quick-setup") for p in plans)
    if quick_active:
        quick = read_json("一键配置方案.json")
        profile = quick.get("profile") if isinstance(quick, dict) else None
        phases = profile.get("phases") if isinstance(profile, dict) else None
        if isinstance(phases, list):
            clean = [p for p in phases if isinstance(p, dict)]
            for i, ph in enumerate(clean):
                start = valid_day(ph.get("start") or ph.get("from"))
                end = valid_day(ph.get("end") or ph.get("to"))
                if start and end and start.isoformat() <= iso <= end.isoformat():
                    return phase_item(ph, today, clean[i + 1] if i + 1 < len(clean) else None)
    for plan in plans:
        if plan["_start"].isoformat() <= iso <= plan["_end"].isoformat():
            total = (plan["_end"] - plan["_start"]).days + 1
            done = (today - plan["_start"]).days + 1
            return {
                "id": plan.get("kind") or plan.get("id") or "plan",
                "name": plan.get("name") or "当前计划",
                "topic": "、".join([str(s) for s in (plan.get("subjects") or []) if s]),
                "from": plan["_start"].isoformat(), "to": plan["_end"].isoformat(),
                "day": max(0, min(total, done)), "total": total,
                "pct": round(max(0, min(total, done)) / total * 100) if total else 0,
                "next": None,
            }
    return None


GOAL_LABELS = {"final": "期末", "kaoyan": "考研初试", "certificate": "证书", "self": "自学"}


def active_profile(plans: list[dict]) -> dict | None:
    """当前一键配置方案（仅当进行中计划确实来自一键配置时读取）。"""
    if not any(str(p.get("id") or "").startswith("quick-setup") for p in plans):
        return None
    quick = read_json("一键配置方案.json")
    profile = quick.get("profile") if isinstance(quick, dict) else None
    return profile if isinstance(profile, dict) else None


def build_exam(today: date, plans: list[dict], profile: dict | None = None) -> dict | None:
    """返回考试倒计时，同时带类型与名称，避免所有考试都被叫作“初试”。"""
    candidates = []
    for plan in plans:
        d = valid_day(plan.get("exam") or plan.get("end"))
        if d:
            candidates.append((d, plan))
    p_day = valid_day(profile.get("examDate")) if isinstance(profile, dict) else None
    if p_day:
        candidates.append((p_day, plans[0] if plans else {}))
    if not candidates:
        return None
    exam, plan = min(candidates, key=lambda pair: pair[0])
    kind = str((profile or {}).get("goal") or plan.get("kind") or "exam").strip()
    label = GOAL_LABELS.get(kind) or GOAL_LABELS.get(str(plan.get("kind") or "")) or "考试"
    name = str((profile or {}).get("goalName") or plan.get("name") or "").strip()
    if name in ("期末", "考研", "初试", "证书", "自学"):
        name = ""
    exam_time = str((profile or {}).get("examTime") or plan.get("time") or "").strip()
    days = diff_days(today.isoformat(), exam.isoformat())
    return {
        "date": exam.isoformat(), "days": days,
        "type": kind, "type_label": label, "name": name, "time": exam_time,
        "title": f"{name or label} {days} 天" if days >= 0 else f"{name or label} 已结束 {abs(days)} 天",
    }


def resolve_goal(plans: list[dict], profile: dict | None) -> dict:
    """今日目标单一口径：用户显式打卡配置 > 一键配置方案 > 活动计划周容量/7 > 60 兜底。"""
    ck_cfg = read_json("打卡配置.json")
    if isinstance(ck_cfg, dict):
        try:
            raw = int(ck_cfg.get("goal_min") or 0)
        except Exception:
            raw = 0
        if raw > 0:
            return {"minutes": raw, "source": "打卡配置.json", "explicit": True}
    if isinstance(profile, dict):
        try:
            raw = int(profile.get("dailyMinutes") or 0)
        except Exception:
            raw = 0
        if raw > 0:
            return {"minutes": raw, "source": "一键配置方案.json · 每天投入", "explicit": False}
    for plan in plans:
        for key in ("daily_minutes", "dailyMinutes"):
            try:
                raw = int(plan.get(key) or 0)
            except Exception:
                raw = 0
            if raw > 0:
                return {"minutes": raw, "source": f"规划配置.json · {plan.get('name') or plan.get('id')}", "explicit": False}
        try:
            weekly = float(plan.get("weekly_hours") or 0)
        except Exception:
            weekly = 0
        if weekly > 0:
            return {"minutes": max(1, round(weekly * 60 / 7)), "source": f"规划配置.json · 每周 {weekly:g} 小时 ÷ 7", "explicit": False}
    return {"minutes": 60, "source": "默认兜底", "explicit": False}


def build_checkin(today: date, goal_info: dict | None = None) -> dict:
    ck = load_module("打卡.py")
    rows = ck.load()
    cfg = ck.load_cfg()
    goal = int((goal_info or {}).get("minutes") or cfg.get("goal_min") or ck.DEFAULT_GOAL)
    goal_source = str((goal_info or {}).get("source") or ("打卡配置.json" if cfg.get("goal_min") else "打卡.py 默认兜底"))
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
        "goal_source": goal_source,
        "goal_explicit": bool((goal_info or {}).get("explicit")),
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
        "status": "empty" if not rows else ("cleared" if due_rows == [] else "due"),
        "empty_reason": "还没有复习记录，先完成一次复习或从闪卡开始" if not rows else ("今日到期复习已全部完成" if not due_rows else ""),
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
        "status": "empty" if not items else ("cleared" if not dued else "due"),
        "empty_reason": "还没有错题记录，错题本有内容后才会计入" if not items else ("今日到期错题已全部重做" if not dued else ""),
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


def build_today(snapshot: dict, today: date, plans: list[dict], profile: dict | None, goal_info: dict) -> dict:
    """单一“今日真相”：所有页面只读这一处，并记录来源、样本量与零值原因。"""
    checkin = snapshot["checkin"]
    review = snapshot["review"]
    wrong = snapshot["wrong"]
    weak = snapshot["weak_points"]
    exam = snapshot["exam"]
    phase = snapshot["phase"]
    active_subject = ""
    if isinstance(profile, dict):
        active_subject = str(profile.get("primarySubject") or "").strip()
    if not active_subject and plans:
        subjects = plans[0].get("subjects") or []
        active_subject = str(subjects[0] if subjects else "").strip()

    review_total = int(review.get("total") or 0)
    review_due = int(review.get("due") or 0)
    wrong_total = int(wrong.get("total") or 0)
    wrong_passed = int(wrong.get("passed") or 0)
    weak_aligned = bool(weak.get("aligned", True))
    weak_top = (weak.get("top") or []) if weak_aligned else []

    next_action = {"kind": "empty", "label": "今天还没有可执行任务", "reason": "先在「计划 / 一键配置」里定一个目标，或导入一门课；没有记录时不会编造任务。"}
    if review_due > 0:
        next_action = {"kind": "review", "label": f"复习 {review_due} 个到期项", "reason": f"复习队列到期 {review_due} 项，来自复习记录.csv", "count": review_due}
    elif wrong.get("due", 0) > 0:
        next_action = {"kind": "wrong", "label": f"重做 {wrong['due']} 道到期错题", "reason": f"错题重做队列到期 {wrong['due']} 道，来自错题复习.json", "count": wrong["due"]}
    elif weak_top:
        first = weak_top[0]
        next_action = {"kind": "weak", "label": f"{first.get('chapter') or first.get('name') or '薄弱章节'}：{first.get('action') or '先补基础'}",
                       "reason": f"知识地图状态为「{first.get('status') or '未学'}」，{first.get('num') or 1} 号薄弱点", "count": 1}
    elif review.get("next"):
        nxt = review["next"]
        next_action = {"kind": "upcoming", "label": f"预习后 {nxt.get('in_days')} 天到期的复习项", "reason": f"最近到期：{nxt.get('topic')}（{nxt.get('due')}）"}
    elif wrong.get("next"):
        nxt = wrong["next"]
        next_action = {"kind": "upcoming", "label": f"后 {nxt.get('in_days')} 天重做错题", "reason": f"最近到期：{nxt.get('title')}（{nxt.get('due')}）"}

    exam_days = exam.get("days") if isinstance(exam, dict) else None
    return {
        "date": today.isoformat(),
        "generated_at": snapshot.get("generated_at"),
        "goal": {"minutes": checkin.get("goal"), "source": checkin.get("goal_source"), "explicit": bool(checkin.get("goal_explicit")), "today_minutes": checkin.get("today_minutes", 0)},
        "exam": exam,
        "phase": phase,
        "active_subject": active_subject,
        "review": {"total": review_total, "due": review_due, "status": review.get("status"), "reason": review.get("empty_reason") or ""},
        "wrong": {"total": wrong_total, "due": int(wrong.get("due") or 0), "passed": wrong_passed, "status": wrong.get("status"), "reason": wrong.get("empty_reason") or ""},
        "weak": {"aligned": weak_aligned, "source_subject": weak.get("source_subject") or "", "active_subject": active_subject, "top": len(weak_top)},
        "next_action": next_action,
        "evidence": {
            "mastery": {"value": int(review.get("mastered") or 0), "total": review_total, "sample": review_total,
                        "label": "复习掌握项", "note": "样本不足" if review_total == 0 else f"{review_total} 个复习项"},
            "review_completion": {"value": None if review_total == 0 else round((review_total - review_due) / review_total * 100), "sample": review_total,
                                  "label": "复习完成率", "note": "还没有复习记录" if review_total == 0 else f"已掌握/已过关 {review_total - review_due} / {review_total}"},
            "wrong_pass_rate": {"value": None if wrong_total == 0 else round(wrong_passed / wrong_total * 100), "sample": wrong_total,
                                "label": "错题过关率", "note": "还没有错题记录" if wrong_total == 0 else f"已过关 {wrong_passed} / {wrong_total}"},
            "coverage": {"value": None, "sample": 0, "label": "考纲覆盖率", "note": "尚未建立考纲章节映射"},
        },
        "secondary": {
            "today_minutes": checkin.get("today_minutes", 0), "goal_minutes": checkin.get("goal"),
            "streak": checkin.get("streak", 0), "best_streak": checkin.get("best", 0),
            "days_total": checkin.get("days_total", 0), "hit30": checkin.get("hit30", 0),
        },
        "exam_days": exam_days,
    }


def build(today: date) -> dict:
    plans = active_plans(read_json("规划配置.json"))
    profile = active_profile(plans)
    phase = build_phase(today, plans)
    exam = build_exam(today, plans, profile)
    goal_info = resolve_goal(plans, profile)
    warnings = []
    if plans and not phase:
        warnings.append("进行中的计划今天不在起止区间内，规划表可能需要更新")
    if not (HERE / "科目配置.json").exists():
        warnings.append("没有 科目配置.json，先跑 python 05-工具\\科目.py init")
    if not (HERE / "打卡记录.csv").exists():
        warnings.append("还没有打卡记录")
    if not (HERE / "复习记录.csv").exists():
        warnings.append("还没有复习记录")
    if not (HERE / "错题复习.json").exists():
        warnings.append("还没有错题记录")
    snapshot = {
        "ok": True,
        "version": 2,
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "date": today.isoformat(),
        "weekday": WEEKDAY[today.weekday()],
        "phase": phase,
        "exam": exam,
        "checkin": build_checkin(today, goal_info),
        "review": build_review(today),
        "wrong": build_wrong(today),
        "weak_points": build_weak_points(today),
        "subjects": build_subjects(today),
        "switches": build_switches(),
        "warnings": warnings,
    }
    active_subject = ""
    if isinstance(profile, dict):
        active_subject = str(profile.get("primarySubject") or "").strip()
    if not active_subject and plans:
        subjects = plans[0].get("subjects") or []
        active_subject = str(subjects[0] if subjects else "").strip()
    weak = snapshot["weak_points"]
    weak["source_subject"] = "自动控制原理" if weak.get("top") else ""
    weak["active_subject"] = active_subject
    weak["aligned"] = (not weak.get("top")) or (not active_subject) or ("自动控制" in active_subject) or ("控制" in active_subject and "电路" not in active_subject)
    if not weak["aligned"]:
        weak["top"] = []
        weak["lapses"] = []
        warnings.append(f"薄弱点台账来自自动控制原理，与当前主攻科目「{active_subject}」不一致，已暂不展示为今日任务")
    snapshot["today"] = build_today(snapshot, today, plans, profile, goal_info)
    return snapshot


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
