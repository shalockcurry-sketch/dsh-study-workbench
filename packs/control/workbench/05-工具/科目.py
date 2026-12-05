"""科目分流 1.0：把科目分成「长期学习」和「短期冲刺」，各走一套机制。

配置文件：同目录 科目配置.json

- 长期（long）：跨度以年计，目标是「会 + 不忘」。
  机制：间隔重复（Anki 四档评分，间隔可拉到 240 天）+ 每周固定时段 + 每月诊断 + 周复盘。
- 冲刺（sprint）：有明确截止日，目标是「拿分 + 手感」。
  机制：倒计时每日配额 + 3 天轮转复习（间隔上限 7 天）+ 每周整套模考 + 每天对账。

用法：
  python 科目.py init                 # 首次生成默认配置（已有则不覆盖）
  python 科目.py init --force         # 重建默认配置（会把旧配置备份成 .bak）
  python 科目.py list                 # 全部科目：类型 / 窗口 / 剩余天数 / 进度 / 今日配额
  python 科目.py plan "期末冲刺·自控"   # 这个科目该按什么机制跑
  python 科目.py quota "期末冲刺·自控"  # 冲刺配额对账（长期给本周时段建议）
  python 科目.py done "期末冲刺·自控" --units 2   # 记进度：又完成 2 章/套
  python 科目.py set "期末冲刺·自控" --from 2026-12-01 --to 2027-01-15 --total 12
  python 科目.py set "数学一" --type long --hours-week 8
  python 科目.py add --type long --name "概率论" --hours-week 4
  python 科目.py add --type sprint --name "信号冲刺" --from 2027-05-01 --to 2027-06-15 --total 10 --unit 章 --hours-day 1.5
  python 科目.py edit "概率论" --name "概率论与数理统计" --hours-week 5
  python 科目.py pause "概率论"      # 暂停：不计配额，不删复习/打卡/错题记录
  python 科目.py resume "概率论"
  python 科目.py remove "概率论"     # 只删科目配置
  python 科目.py check                # 窗口/数量一致性检查（跳过暂停项）
"""
from __future__ import annotations

import argparse
import json
import math
import shutil
import sys
from datetime import date, timedelta
from pathlib import Path
from uuid import uuid4

HERE = Path(__file__).resolve().parent
CFG = HERE / "科目配置.json"
CHECKIN = HERE / "打卡记录.csv"

DEFAULTS = {
    "version": 1,
    "note": "窗口与总量是按常见校历/考试节奏填的模板，按本校校历和目标校招生简章改",
    "long": [
        {"id": "math", "name": "数学一", "hours_per_week": 8, "note": "课本 + 660 题，P0–P6 主线"},
        {"id": "english", "name": "英语一", "hours_per_week": 4, "note": "词汇每天 20 分钟，真题从 P3 起"},
        {"id": "auto", "name": "自动控制原理", "hours_per_week": 6, "note": "专业课主线，配知识地图与错题本"},
        {"id": "measure", "name": "测控基础", "hours_per_week": 3, "note": "传感器 / 误差 / 信号，跟课程同步"},
    ],
    "sprint": [
        {"id": "final-auto", "name": "期末冲刺·自控", "from": "2026-12-01", "to": "2027-01-15",
         "total_units": 12, "done_units": 0, "unit": "章", "hours_per_day": 1.5,
         "note": "按教学周倒排；窗口按本校校历改"},
        {"id": "mock", "name": "真题模考", "from": "2028-10-01", "to": "2028-12-20",
         "total_units": 20, "done_units": 0, "unit": "套", "hours_per_day": 2.0,
         "note": "近 20 年真题，一周 2–3 套，含批改与错题回炉"},
        {"id": "reinterview", "name": "复试准备", "from": "2029-01-01", "to": "2029-03-31",
         "total_units": 6, "done_units": 0, "unit": "轮", "hours_per_day": 2.0,
         "note": "笔试+面试+英语口语，按轮推进"},
    ],
}


def load():
    if not CFG.exists():
        return None
    try:
        return json.loads(CFG.read_text(encoding="utf-8"))
    except Exception:
        return None


def save(cfg):
    tmp = CFG.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CFG)


def init(force=False):
    if CFG.exists() and not force:
        print(f"配置已存在，不覆盖：{CFG}\n要重建用 --force（旧文件会备份成 .bak）。")
        return
    if CFG.exists():
        bak = CFG.with_suffix(".json.bak")
        shutil.copy2(CFG, bak)
        print(f"旧配置已备份：{bak.name}")
    save(DEFAULTS)
    print(f"已生成默认配置：{CFG}")
    print("长期 4 门：" + "、".join(s["name"] for s in DEFAULTS["long"]))
    print("冲刺 3 个：" + "、".join(s["name"] for s in DEFAULTS["sprint"]))


def all_subjects(cfg):
    out = []
    for s in cfg.get("long", []):
        out.append({**s, "type": "long", "paused": bool(s.get("paused"))})
    for s in cfg.get("sprint", []):
        out.append({**s, "type": "sprint", "paused": bool(s.get("paused"))})
    return out


def find(cfg, key):
    """返回 (配置里的真实对象, 类型)；对象可直接改并 save。"""
    for bucket, typ in (("long", "long"), ("sprint", "sprint")):
        for s in cfg.get(bucket, []):
            if s.get("name") == key or s.get("id") == key:
                return s, typ
    return None, None


def _period_name(cfg, typ):
    return "长期" if typ == "long" else "冲刺"


def _unique_id(cfg):
    used = {s.get("id") for s in all_subjects(cfg)}
    while True:
        candidate = f"custom-{uuid4().hex[:8]}"
        if candidate not in used:
            return candidate


def _as_date(value, label):
    if not value:
        raise ValueError(f"{label}不能为空")
    try:
        return date.fromisoformat(str(value))
    except ValueError:
        raise ValueError(f"{label}格式应为 YYYY-MM-DD") from None


def _validate_sprint(item):
    start = _as_date(item.get("from"), "开始日期")
    end = _as_date(item.get("to"), "结束日期")
    if start > end:
        raise ValueError("开始日期不能晚于结束日期")
    try:
        total = int(item.get("total_units") or 0)
    except (TypeError, ValueError):
        raise ValueError("总量必须是整数") from None
    if total <= 0:
        raise ValueError("总量必须大于 0")
    item["total_units"] = total
    item["done_units"] = max(0, int(item.get("done_units") or 0))
    item["unit"] = str(item.get("unit") or "章").strip() or "章"
    item["hours_per_day"] = max(0.0, float(item.get("hours_per_day") or 0))


def add_subject(cfg, typ, name, hours_week=None, start=None, end=None,
                total=None, unit=None, hours_day=None, note=""):
    name = (name or "").strip()
    if not name:
        raise ValueError("科目名不能为空")
    if find(cfg, name)[0]:
        raise ValueError(f"科目已存在：{name}")
    if typ == "long":
        try:
            hours = float(hours_week)
        except (TypeError, ValueError):
            raise ValueError("长期科目需要每周目标小时数") from None
        if hours <= 0:
            raise ValueError("每周目标小时数必须大于 0")
        item = {
            "id": _unique_id(cfg), "name": name,
            "hours_per_week": hours, "note": (note or "").strip(),
        }
        cfg.setdefault("long", []).append(item)
    elif typ == "sprint":
        item = {
            "id": _unique_id(cfg), "name": name,
            "from": start, "to": end, "total_units": total,
            "done_units": 0, "unit": unit or "章",
            "hours_per_day": hours_day if hours_day is not None else 1.5,
            "note": (note or "").strip(),
        }
        _validate_sprint(item)
        cfg.setdefault("sprint", []).append(item)
    else:
        raise ValueError("类型只能是 long 或 sprint")
    save(cfg)
    return item


def remove_subject(cfg, name):
    item, typ = find(cfg, name)
    if not item:
        raise ValueError(f"没找到科目：{name}")
    cfg[typ] = [s for s in cfg.get(typ, []) if s is not item]
    save(cfg)
    return item


def set_paused(cfg, name, paused):
    item, _ = find(cfg, name)
    if not item:
        raise ValueError(f"没找到科目：{name}")
    if paused:
        item["paused"] = True
    else:
        item.pop("paused", None)
    save(cfg)
    return item


def edit_subject(cfg, original, name=None, hours_week=None, start=None, end=None,
                 total=None, unit=None, hours_day=None, note=None):
    item, typ = find(cfg, original)
    if not item:
        raise ValueError(f"没找到科目：{original}")
    if name is not None and name.strip() and name.strip() != item.get("name"):
        new_name = name.strip()
        if find(cfg, new_name)[0]:
            raise ValueError(f"科目已存在：{new_name}")
        item["name"] = new_name
    if hours_week is not None:
        try:
            hours = float(hours_week)
        except (TypeError, ValueError):
            raise ValueError("每周目标小时数必须是数字") from None
        if hours <= 0:
            raise ValueError("每周目标小时数必须大于 0")
        item["hours_per_week"] = hours
    if start is not None:
        item["from"] = start
    if end is not None:
        item["to"] = end
    if total is not None:
        item["total_units"] = total
    if unit is not None:
        item["unit"] = unit
    if hours_day is not None:
        item["hours_per_day"] = hours_day
    if note is not None:
        item["note"] = note.strip()
    if typ == "sprint":
        _validate_sprint(item)
    elif not item.get("hours_per_week"):
        raise ValueError("长期科目需要每周目标小时数")
    save(cfg)
    return item


def sprint_math(s, today=None):
    today = today or date.today()
    try:
        start = date.fromisoformat(s["from"])
        end = date.fromisoformat(s["to"])
    except (KeyError, ValueError):
        return None
    days_left = (end - today).days + 1
    total_days = (end - start).days + 1
    total = max(0, int(s.get("total_units") or 0))
    done = max(0, int(s.get("done_units") or 0))
    remaining = max(0, total - done)
    quota = math.ceil(remaining / days_left) if days_left > 0 and remaining else 0
    elapsed = min(max((today - start).days, 0), total_days)
    expected = math.ceil(total * elapsed / total_days) if total and total_days else 0
    return {
        "days_left": days_left, "total_days": total_days, "total": total, "done": done,
        "remaining": remaining, "quota": quota, "expected": expected,
        "lag": max(0, expected - done), "ended": days_left <= 0, "not_started": today < start,
    }


def week_minutes_by_subject():
    """从打卡记录里取本周（周一起）各科目分钟数。"""
    if not CHECKIN.exists():
        return {}
    import csv
    today = date.today()
    monday = today - timedelta(days=today.weekday())
    out = {}
    with CHECKIN.open("r", encoding="utf-8-sig", newline="") as f:
        for r in csv.DictReader(f):
            try:
                d = date.fromisoformat((r.get("date") or "").strip())
            except ValueError:
                continue
            if d < monday or d > today:
                continue
            if (r.get("kind") or "study") != "study":
                continue
            subj = (r.get("subject") or "综合").strip() or "综合"
            out[subj] = out.get(subj, 0) + int(float(r.get("minutes") or 0))
    return out


def pad(s, width):
    """按显示宽度补空格（中文按 2 格算）。"""
    import unicodedata
    w = sum(2 if unicodedata.east_asian_width(c) in "WF" else 1 for c in s)
    return s + " " * max(0, width - w)


def cmd_list(cfg):
    today = date.today()
    subjects = all_subjects(cfg)
    if not subjects:
        print("配置里没有科目：先 python 科目.py init")
        return
    print(pad("科目", 18) + pad("类型", 6) + pad("窗口", 26) + pad("状态", 24) + "进度/配额")
    for s in subjects:
        if s.get("paused"):
            print(pad(s["name"], 18) + pad("长期" if s["type"] == "long" else "冲刺", 6)
                  + pad("已暂停", 26) + pad("不计配额，复习照常", 24) + "—")
            continue
        if s["type"] == "long":
            win = "长期（P0–P6）"
            state = f"本周目标 {s.get('hours_per_week', 0)} 小时"
            quota = "间隔重复，上限 240 天"
        else:
            m = sprint_math(s, today)
            if not m:
                print(pad(s["name"], 18) + pad("冲刺", 6) + pad("窗口缺失", 26) + pad("先 set --from/--to", 24))
                continue
            win = f"{s['from']} ~ {s['to']}"
            if m["ended"]:
                state = "已结束 → 回长期机制"
                quota = f"{m['done']}/{m['total']} {s.get('unit', '')}"
            elif m["not_started"]:
                state = f"未开始（{(date.fromisoformat(s['from']) - today).days} 天后）"
                quota = "—"
            else:
                state = f"剩 {m['days_left']} 天" + (f"，欠 {m['lag']}" if m["lag"] else "")
                quota = f"{m['done']}/{m['total']} {s.get('unit', '')}｜今日 {m['quota']}"
        print(pad(s["name"], 18) + pad("长期" if s["type"] == "long" else "冲刺", 6) + pad(win, 26) + pad(state, 24) + quota)


def cmd_plan(cfg, key):
    s, stype = find(cfg, key)
    if not s:
        print(f"没找到科目：{key}（用 list 看名字）")
        sys.exit(1)
    if s.get("paused"):
        print(f"【已暂停】{s['name']}：不计配额；恢复用 python 科目.py resume \"{s['name']}\"")
        return
    if stype == "long":
        print(f"【长期】{s['name']}｜每周 {s.get('hours_per_week', 0)} 小时")
        print("节奏：每周固定 2–3 个时段，每次 60–90 分钟；不追进度，追「能讲出来」。")
        print("复习：Anki 四档评分（again/hard/good/easy），间隔可拉到 240 天；每天最多清 25 条。")
        print("验收：合书讲出本章框架 + 做对 3 道典型题；每月跑一次 诊断.py 看薄弱章。")
        print("复盘：周日在 99-每周复盘.md 写「本周能讲的新东西 / 还讲不出的」。")
        print("冲刺期处理：降频但不掐断，每周至少摸 2 次，防止回生。")
    else:
        m = sprint_math(s)
        print(f"【冲刺】{s['name']}｜{s['from']} ~ {s['to']}｜共 {s.get('total_units', 0)} {s.get('unit', '')}")
        if not m:
            print("窗口没填全，先 set --from/--to。")
            return
        if m["ended"]:
            print("窗口已结束：按长期机制走（add 到复习台账，四档评分）。")
            return
        print(f"倒计时：剩 {m['days_left']} 天（共 {m['total_days']} 天）；已完成 {m['done']}，剩 {m['remaining']}")
        print(f"今日配额：{m['quota']} {s.get('unit', '')}；按今天算应完成 {m['expected']}，当前欠 {m['lag']}。")
        print("节奏：每天先配额、再对账；复习用「3 天轮转」——复习调度.py add --mode sprint，间隔上限 7 天。")
        print("每周：1 次整套限时模考（按考试时长），批改后错题当天进错题本，次日重做。")
        print("验收：配额清零 + 模考分数记录 + 错题重做队列当日清空。")
        print("欠账处理：连续 2 天没清配额 → 砍范围（降 total_units），不加时长。")


def cmd_quota(cfg, key):
    s, stype = find(cfg, key)
    if not s:
        print(f"没找到科目：{key}")
        sys.exit(1)
    if s.get("paused"):
        print(f"{s['name']}：已暂停，不计配额。恢复用 python 科目.py resume \"{s['name']}\"")
        return
    if stype == "long":
        target = float(s.get("hours_per_week") or 0)
        actual = week_minutes_by_subject().get(s["name"], 0) / 60
        pct = round(actual / target * 100) if target else 0
        print(f"{s['name']}：本周 {actual:.1f}h / 目标 {target:.0f}h（{pct}%）")
        if target and actual < target * 0.6:
            print("进度偏慢：本周还没到 60%，先保底 2 次整块时段，别再切碎。")
        return
    m = sprint_math(s)
    if not m:
        print("窗口没填全，先 set --from/--to。")
        return
    print(f"{s['name']}：剩 {m['days_left']} 天，剩 {m['remaining']} {s.get('unit', '')}")
    print(f"今日配额 {m['quota']} {s.get('unit', '')}；应完成 {m['expected']}，当前完成 {m['done']}，欠 {m['lag']}")
    if m["lag"]:
        print("已欠账：今天先补欠账再学新的；连续两天欠账就砍总量。")
    if m["quota"]:
        need_days = math.ceil(m["remaining"] / m["quota"])
        print(f"按今日配额推进，还需 {need_days} 天；窗口剩 {m['days_left']} 天。")
    print(f"每天可投入 {s.get('hours_per_day', 0)} 小时，超额就顺手多做 1 个{ s.get('unit', '') }。")


def cmd_done(cfg, key, units):
    s, stype = find(cfg, key)
    if not s:
        print(f"没找到科目：{key}")
        sys.exit(1)
    if s.get("paused"):
        print(f"{s['name']} 已暂停：先 resume 再记进度。")
        return
    if stype == "long":
        print(f"{s['name']} 是长期科目：进度用复习台账（复习调度.py）和打卡时长记，不用 done。")
        return
    total = int(s.get("total_units") or 0)
    done = int(s.get("done_units") or 0) + units
    if total and done > total:
        print(f"超出总量（{done}/{total}），按 {total} 记。")
        done = total
    s["done_units"] = done
    save(cfg)
    m = sprint_math(s)
    print(f"{s['name']}：{done}/{total} {s.get('unit', '')}，剩 {m['remaining']}、{m['days_left']} 天，今日配额 {m['quota']}")


def cmd_set(cfg, key, args):
    s, stype = find(cfg, key)
    if not s:
        print(f"没找到科目：{key}")
        sys.exit(1)
    if args.type and args.type != stype:
        cfg["long"] = [x for x in cfg.get("long", []) if x.get("id") != s.get("id")]
        cfg["sprint"] = [x for x in cfg.get("sprint", []) if x.get("id") != s.get("id")]
        cfg["long" if args.type == "long" else "sprint"].append(s)
        stype = args.type
        print(f"已改为{'长期' if stype == 'long' else '冲刺'}：{s.get('name')}")
    if args.start:
        s["from"] = args.start
    if args.end:
        s["to"] = args.end
    if args.total is not None:
        s["total_units"] = args.total
    if args.daily is not None:
        s["hours_per_day"] = args.daily
    if args.hours_week is not None:
        s["hours_per_week"] = args.hours_week
    if args.unit:
        s["unit"] = args.unit
    save(cfg)
    print("已更新：" + "，".join(f"{k}={s.get(k)}" for k in ("from", "to", "total_units", "unit", "hours_per_day", "hours_per_week") if s.get(k) is not None))


def cmd_add(cfg, args):
    item = add_subject(
        cfg, args.type, args.name, hours_week=args.hours_week,
        start=args.start, end=args.end, total=args.total,
        unit=args.unit, hours_day=args.hours_day, note=args.note,
    )
    print(f"✓ 已添加{_period_name(cfg, args.type)}科目：{item['name']}")


def cmd_remove(cfg, key):
    item = remove_subject(cfg, key)
    print(f"✓ 已删除科目：{item['name']}")


def cmd_pause(cfg, key):
    item = set_paused(cfg, key, True)
    print(f"✓ 已暂停科目：{item['name']}")


def cmd_resume(cfg, key):
    item = set_paused(cfg, key, False)
    print(f"✓ 已恢复科目：{item['name']}")


def cmd_edit(cfg, args):
    item = edit_subject(
        cfg, args.name, name=args.new_name, hours_week=args.hours_week,
        start=args.start, end=args.end, total=args.total,
        unit=args.unit, hours_day=args.hours_day, note=args.note,
    )
    print(f"✓ 已更新科目：{item['name']}")


def cmd_check(cfg):
    today = date.today()
    problems = []
    for s in all_subjects(cfg):
        if s.get("paused"):
            continue
        if s["type"] == "long":
            if not s.get("hours_per_week"):
                problems.append(f"{s['name']}：长期科目缺 hours_per_week")
            continue
        m = sprint_math(s, today)
        if not m:
            problems.append(f"{s['name']}：窗口日期缺失或格式不对")
            continue
        if not m["total"]:
            problems.append(f"{s['name']}：total_units 为 0，配额算不出来")
        if m["total"] and m["done"] > m["total"]:
            problems.append(f"{s['name']}：done_units 超过总量")
        if m["not_started"] and m["total"] and m["done"]:
            problems.append(f"{s['name']}：还没开始却有进度")
        if m["ended"] and m["remaining"]:
            problems.append(f"{s['name']}：窗口已结束但还剩 {m['remaining']}，需砍范围或延期")
    if problems:
        print("发现问题：")
        for p in problems:
            print(f"  ✗ {p}")
        sys.exit(1)
    print(f"科目配置正常：长期 {len(cfg.get('long', []))} 门、冲刺 {len(cfg.get('sprint', []))} 个，窗口与总量自洽。")


def main():
    ap = argparse.ArgumentParser(description="控制学习工作台 · 科目分流（长期 / 冲刺）")
    sub = ap.add_subparsers(dest="cmd")
    p_init = sub.add_parser("init"); p_init.add_argument("--force", action="store_true")
    sub.add_parser("list")
    p_plan = sub.add_parser("plan"); p_plan.add_argument("name")
    p_quota = sub.add_parser("quota"); p_quota.add_argument("name")
    p_done = sub.add_parser("done"); p_done.add_argument("name"); p_done.add_argument("--units", type=int, required=True)
    p_set = sub.add_parser("set")
    p_set.add_argument("name")
    p_set.add_argument("--type", choices=["long", "sprint"])
    p_set.add_argument("--from", dest="start")
    p_set.add_argument("--to", dest="end")
    p_set.add_argument("--total", type=int)
    p_set.add_argument("--daily", type=float)
    p_set.add_argument("--hours-week", type=float, dest="hours_week")
    p_set.add_argument("--unit")
    p_add = sub.add_parser("add")
    p_add.add_argument("--type", choices=["long", "sprint"], required=True)
    p_add.add_argument("--name", required=True)
    p_add.add_argument("--hours-week", type=float, dest="hours_week")
    p_add.add_argument("--from", dest="start")
    p_add.add_argument("--to", dest="end")
    p_add.add_argument("--total", type=int)
    p_add.add_argument("--unit")
    p_add.add_argument("--hours-day", type=float, dest="hours_day")
    p_add.add_argument("--note", default="")
    p_remove = sub.add_parser("remove"); p_remove.add_argument("name")
    p_pause = sub.add_parser("pause"); p_pause.add_argument("name")
    p_resume = sub.add_parser("resume"); p_resume.add_argument("name")
    p_edit = sub.add_parser("edit")
    p_edit.add_argument("name")
    p_edit.add_argument("--name", dest="new_name")
    p_edit.add_argument("--hours-week", type=float, dest="hours_week")
    p_edit.add_argument("--from", dest="start")
    p_edit.add_argument("--to", dest="end")
    p_edit.add_argument("--total", type=int)
    p_edit.add_argument("--unit")
    p_edit.add_argument("--hours-day", type=float, dest="hours_day")
    p_edit.add_argument("--note")
    sub.add_parser("check")
    args = ap.parse_args()

    if args.cmd == "init":
        init(args.force)
        return
    cfg = load()
    if not cfg:
        print("还没有科目配置：先 python 科目.py init")
        return
    try:
        if not args.cmd or args.cmd == "list":
            cmd_list(cfg)
        elif args.cmd == "plan":
            cmd_plan(cfg, args.name)
        elif args.cmd == "quota":
            cmd_quota(cfg, args.name)
        elif args.cmd == "done":
            cmd_done(cfg, args.name, args.units)
        elif args.cmd == "set":
            cmd_set(cfg, args.name, args)
        elif args.cmd == "add":
            cmd_add(cfg, args)
        elif args.cmd == "remove":
            cmd_remove(cfg, args.name)
        elif args.cmd == "pause":
            cmd_pause(cfg, args.name)
        elif args.cmd == "resume":
            cmd_resume(cfg, args.name)
        elif args.cmd == "edit":
            cmd_edit(cfg, args)
        else:
            cmd_check(cfg)
    except ValueError as error:
        print(f"✗ {error}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()
