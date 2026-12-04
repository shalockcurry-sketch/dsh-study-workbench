#!/usr/bin/env python3
"""学习计划的独立状态与每周时间分配。

原则：
- 只有 state=active 且时间窗与本周重叠的计划，才进入自动规划；
- 暂停/结束一个计划只改它自己，不影响其他计划；
- 多个 active 计划按“申请时长 × 优先级”分配每周容量；
- 本脚本只读写 05-工具\\规划配置.json，不碰科目、复习、打卡、错题或笔记。
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CONFIG = Path(os.environ.get("STUDY_PLAN_CONFIG", HERE / "规划配置.json"))

STATES = ("off", "active", "paused", "ended")
STATE_LABELS = {
    "off": "未开启",
    "active": "进行中",
    "paused": "已暂停",
    "ended": "已结束",
}
DEFAULT_CAPACITY = 14.0
DEFAULT_ROUND = 0.5
DEFAULT_RHYTHM = {
    "coursework_reserve_hours": 4.0,
    "weekend_rest_hours": 4.0,
    "light_day": "sunday",
    "light_day_max_hours": 2.0,
    "holiday_factor": 0.5,
    "max_weekday_hours": 4.0,
    "max_weekend_hours": 6.0,
    "min_sleep_hours": 7.0,
}

DEFAULT_CONFIG = {
    "version": 1,
    "auto_plan": True,
    "note": "自动规划只读取 state=active 且时间窗与本周重叠的计划；暂停/结束互不影响。",
    "settings": {
        "weekly_capacity_hours": DEFAULT_CAPACITY,
        "round_to": DEFAULT_ROUND,
        "weekly_rhythm": {
            "coursework_reserve_hours": 4.0,
            "weekend_rest_hours": 4.0,
            "light_day": "sunday",
            "light_day_max_hours": 2.0,
            "holiday_factor": 0.5,
            "max_weekday_hours": 4.0,
            "max_weekend_hours": 6.0,
            "min_sleep_hours": 7.0,
        },
    },
    "plans": [
        {
            "id": "kaoyan",
            "name": "考研",
            "kind": "kaoyan",
            "state": "off",
            "start": "2026-12-01",
            "end": "2028-12-23",
            "exam": "2028-12-23",
            "weekly_hours": 10,
            "priority": 3,
            "subjects": ["数学一", "英语一", "自动控制原理", "测控基础"],
            "note": "控制方向；院校未定，以目标校当年招生目录为准。",
        },
        {
            "id": "cet6",
            "name": "六级",
            "kind": "cet6",
            "state": "off",
            "start": "",
            "end": "",
            "exam": "",
            "weekly_hours": 3,
            "priority": 4,
            "subjects": ["英语"],
            "note": "考试日期未定；开启前补考试日期或目标分数。",
        },
        {
            "id": "other",
            "name": "其他科目",
            "kind": "other",
            "state": "off",
            "start": "",
            "end": "",
            "exam": "",
            "weekly_hours": 4,
            "priority": 2,
            "subjects": ["课程/期末/竞赛"],
            "note": "课程作业、期末或竞赛等；按需改备注和科目。",
        },
    ],
}


def today() -> date:
    return date.today()


def read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def load() -> dict:
    cfg = read_json(CONFIG, None)
    if not isinstance(cfg, dict):
        cfg = json.loads(json.dumps(DEFAULT_CONFIG, ensure_ascii=False))
    cfg.setdefault("settings", {})
    cfg.setdefault("plans", [])
    if not isinstance(cfg.get("auto_plan"), bool):
        cfg["auto_plan"] = True
    return cfg


def save(cfg: dict) -> None:
    cfg["updated_at"] = datetime.now().strftime("%Y-%m-%dT%H:%M:%S")
    tmp = CONFIG.with_name(CONFIG.name + ".tmp")
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, CONFIG)


def parse_date(value, label: str) -> date | None:
    text = str(value or "").strip()
    if not text:
        return None
    try:
        return date.fromisoformat(text)
    except Exception as exc:
        raise ValueError(f"{label}不是合法日期（YYYY-MM-DD）：{text}") from exc


def all_plans(cfg: dict) -> list[dict]:
    return list(cfg.get("plans") or [])


def find_plan(cfg: dict, key: str) -> dict:
    text = str(key or "").strip()
    for plan in all_plans(cfg):
        if plan.get("id") == text or plan.get("name") == text:
            return plan
    raise ValueError(f"找不到计划：{text or '（空）'}")


def normalize_plan(plan: dict) -> dict:
    plan["state"] = plan.get("state") if plan.get("state") in STATES else "off"
    plan["weekly_hours"] = max(0.0, float(plan.get("weekly_hours") or 0))
    try:
        plan["priority"] = max(1, min(5, int(plan.get("priority") or 3)))
    except Exception:
        plan["priority"] = 3
    if not isinstance(plan.get("subjects"), list):
        plan["subjects"] = []
    return plan


def in_week(plan: dict, week_start: date, week_end: date) -> bool:
    start = parse_date(plan.get("start"), "开始日期")
    end = parse_date(plan.get("end"), "结束日期")
    if end and end < week_start:
        return False
    if start and start > week_end:
        return False
    return True


def active_plans(cfg: dict, week_start: date, week_end: date) -> list[dict]:
    rows = []
    for raw in all_plans(cfg):
        plan = normalize_plan(dict(raw))
        if plan.get("state") != "active":
            continue
        if not in_week(plan, week_start, week_end):
            continue
        rows.append(plan)
    return rows


def _round_to(value: float, step: float) -> float:
    if step <= 0:
        return round(value, 1)
    return round(value / step) * step


def allocate_hours(plans: list[dict], capacity: float, round_to: float = DEFAULT_ROUND) -> dict[str, float]:
    """按申请时长 × 优先级分配，单项不超过申请时长；总分配不超过容量。"""
    capacity = max(0.0, float(capacity or 0))
    asks = {p["id"]: max(0.0, float(p.get("weekly_hours") or 0)) for p in plans}
    if not asks or capacity <= 0:
        return {key: 0.0 for key in asks}

    total_ask = sum(asks.values())
    if total_ask <= capacity:
        raw = dict(asks)
    else:
        remaining = capacity
        left = set(asks)
        raw: dict[str, float] = {key: 0.0 for key in asks}
        while left and remaining > 1e-9:
            score = {key: max(0.01, asks[key] * max(1, int(next(p.get("priority") or 3 for p in plans if p["id"] == key)))) for key in left}
            score_total = sum(score.values())
            if score_total <= 0:
                break
            shares = {key: remaining * score[key] / score_total for key in left}
            capped = [key for key in left if raw[key] + shares[key] >= asks[key] - 1e-9]
            if not capped:
                for key in left:
                    raw[key] += shares[key]
                remaining = 0
                break
            for key in capped:
                add = max(0.0, asks[key] - raw[key])
                raw[key] += add
                remaining -= add
                left.remove(key)
            if remaining <= 1e-9:
                break
            # 极端情况下，剩余容量继续按剩余计划分配；下一轮会重新计算 score。
    result = {key: _round_to(min(asks[key], value), round_to) for key, value in raw.items()}
    # 四舍五入可能略微超出容量；从分配最大的项里按 step 扣回。
    step = max(0.01, float(round_to or 0.1))
    guard = 0
    while sum(result.values()) > capacity + 1e-9 and guard < 200:
        key = max(result, key=result.get)
        if result[key] <= 0:
            break
        result[key] = max(0.0, round(result[key] - step, 2))
        guard += 1
    return result


def state_view(plan: dict, week_start: date, week_end: date, allocation: dict[str, float], auto_plan: bool = True) -> dict:
    plan = normalize_plan(dict(plan))
    state = plan.get("state", "off")
    start = parse_date(plan.get("start"), "开始日期")
    end = parse_date(plan.get("end"), "结束日期")
    now = today()
    scheduled = auto_plan and state == "active" and in_week(plan, week_start, week_end)
    if state == "active" and not auto_plan:
        label = STATE_LABELS.get(state, state)
    elif state == "active" and not scheduled:
        if end and end < week_start:
            label = "已过期"
        elif start and start > week_end:
            label = "未到时间"
        else:
            label = "未排入本周"
    else:
        label = STATE_LABELS.get(state, state)
    days_left = (end - now).days if end else None
    return {
        **plan,
        "state_label": label,
        "scheduled": scheduled,
        "days_left": days_left,
        "allocated_hours": round(float(allocation.get(plan.get("id"), 0)), 2),
    }


def rhythm_config(cfg: dict) -> dict:
    rhythm = dict(DEFAULT_RHYTHM)
    for key, value in ((cfg.get("settings") or {}).get("weekly_rhythm") or {}).items():
        if key in rhythm and value is not None:
            rhythm[key] = value
    return rhythm


def capacity_for_plans(active: list[dict], capacity: float, cfg: dict) -> tuple[float, float]:
    """返回（可分给计划的容量，课程作业保底）。没有「其他科目」计划时先扣保底。"""
    reserve = max(0.0, float(rhythm_config(cfg).get("coursework_reserve_hours") or 0))
    has_other = any(str(plan.get("kind") or "") == "other" for plan in active)
    if has_other:
        return max(0.0, float(capacity or 0)), reserve
    return max(0.0, float(capacity or 0) - reserve), reserve


def status(now: date | None = None, week_offset: int = 0) -> dict:
    cfg = load()
    now = now or today()
    week_start = now - timedelta(days=now.weekday()) + timedelta(days=7 * week_offset)
    week_end = week_start + timedelta(days=6)
    auto_plan = bool(cfg.get("auto_plan", True))
    active = active_plans(cfg, week_start, week_end) if auto_plan else []
    capacity = float((cfg.get("settings") or {}).get("weekly_capacity_hours") or DEFAULT_CAPACITY)
    round_to = float((cfg.get("settings") or {}).get("round_to") or DEFAULT_ROUND)
    plan_capacity, coursework_reserve = capacity_for_plans(active, capacity, cfg)
    allocation = allocate_hours(active, plan_capacity, round_to)
    plans = [state_view(plan, week_start, week_end, allocation, auto_plan) for plan in all_plans(cfg)]
    return {
        "ok": True,
        "format": "control-workbench-plans",
        "version": cfg.get("version", 1),
        "week_start": week_start.isoformat(),
        "week_end": week_end.isoformat(),
        "auto_plan": auto_plan,
        "settings": {
            "weekly_capacity_hours": capacity,
            "plan_capacity_hours": plan_capacity,
            "round_to": round_to,
            "weekly_rhythm": rhythm_config(cfg),
        },
        "coursework_reserve_hours": coursework_reserve,
        "plans": plans,
        "active_count": sum(1 for p in plans if p.get("state") == "active"),
        "scheduled_count": sum(1 for p in plans if p.get("scheduled")),
        "allocated_total": round(sum(allocation.values()), 2),
        "has_active": auto_plan and any(p.get("scheduled") for p in plans),
    }


def set_state(cfg: dict, key: str, state: str) -> dict:
    plan = find_plan(cfg, key)
    if state not in STATES:
        raise ValueError(f"不支持的状态：{state}")
    if state == "active":
        end = parse_date(plan.get("end"), "结束日期")
        if end and end < today():
            raise ValueError("结束日期已经过去，请先编辑结束日期，再开启计划")
        plan["state"] = "active"
        plan.pop("ended_at", None)
        plan.setdefault("started_at", today().isoformat())
        if not plan.get("start"):
            plan["start"] = today().isoformat()
    elif state == "paused":
        if plan.get("state") != "active":
            raise ValueError("只有进行中的计划可以暂停")
        plan["state"] = "paused"
    elif state == "ended":
        plan["state"] = "ended"
        plan["ended_at"] = today().isoformat()
    elif state == "off":
        plan["state"] = "off"
        plan.pop("started_at", None)
        plan.pop("ended_at", None)
    return plan


def update_plan(cfg: dict, key: str, args) -> dict:
    plan = find_plan(cfg, key)
    if args.name is not None:
        name = str(args.name).strip()
        if not name:
            raise ValueError("计划名不能为空")
        for other in all_plans(cfg):
            if other is not plan and other.get("name") == name:
                raise ValueError(f"计划名重复：{name}")
        plan["name"] = name
    if args.kind is not None:
        plan["kind"] = str(args.kind or "other")
    for field in ("start", "end", "exam"):
        if getattr(args, field) is not None:
            value = str(getattr(args, field) or "").strip()
            parse_date(value, field)
            plan[field] = value
    if args.hours is not None:
        hours = float(args.hours)
        if hours <= 0:
            raise ValueError("每周申请时长必须大于 0")
        plan["weekly_hours"] = hours
    if args.priority is not None:
        priority = int(args.priority)
        if not 1 <= priority <= 5:
            raise ValueError("优先级只能是 1–5")
        plan["priority"] = priority
    if args.note is not None:
        plan["note"] = str(args.note or "")
    start = parse_date(plan.get("start"), "开始日期")
    end = parse_date(plan.get("end"), "结束日期")
    if start and end and start > end:
        raise ValueError("开始日期不能晚于结束日期")
    return plan


def add_plan(cfg: dict, args) -> dict:
    name = str(args.name or "").strip()
    if not name:
        raise ValueError("计划名不能为空")
    if any(p.get("name") == name for p in all_plans(cfg)):
        raise ValueError(f"计划名重复：{name}")
    used = {p.get("id") for p in all_plans(cfg)}
    index = 1
    while f"plan-{index}" in used:
        index += 1
    plan = {
        "id": f"plan-{index}",
        "name": name,
        "kind": str(args.kind or "other"),
        "state": "off",
        "start": str(getattr(args, "start", "") or "").strip(),
        "end": str(getattr(args, "end", "") or "").strip(),
        "exam": str(getattr(args, "exam", "") or "").strip(),
        "weekly_hours": float(args.hours or 4),
        "priority": int(args.priority or 2),
        "subjects": [],
        "note": str(args.note or ""),
    }
    validate_plan(plan)
    cfg.setdefault("plans", []).append(plan)
    return plan


def validate_plan(plan: dict) -> None:
    if not plan.get("name"):
        raise ValueError("计划名不能为空")
    start = parse_date(plan.get("start"), "开始日期")
    end = parse_date(plan.get("end"), "结束日期")
    if start and end and start > end:
        raise ValueError("开始日期不能晚于结束日期")
    if float(plan.get("weekly_hours") or 0) <= 0:
        raise ValueError("每周申请时长必须大于 0")
    if not 1 <= int(plan.get("priority") or 3) <= 5:
        raise ValueError("优先级只能是 1–5")


def cmd_list(as_json: bool, week_offset: int = 0) -> int:
    data = status(week_offset=week_offset)
    if as_json:
        print(json.dumps(data, ensure_ascii=False, indent=2))
        return 0
    scope = "本周" if week_offset == 0 else f"偏移 {week_offset} 周"
    print(f"{scope}容量 {data['settings']['weekly_capacity_hours']:g} h（课程保底 {data.get('coursework_reserve_hours', 0):g} h）；已启用 {data['active_count']} 个，排入 {data['scheduled_count']} 个。")
    for plan in data["plans"]:
        window = " ~ ".join(x for x in (plan.get("start"), plan.get("end")) if x) or "未设日期"
        print(f"- {plan['name']}｜{plan['state_label']}｜{window}｜申请 {plan.get('weekly_hours', 0):g}h｜{scope} {plan.get('allocated_hours', 0):g}h")
    if not data["scheduled_count"]:
        if data.get("auto_plan") is False:
            print("自动规划：关闭（计划状态保留，打开开关后恢复）")
        else:
            print(f"自动规划：暂停（没有进行中且落在{scope}时间窗内的计划）")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="学习计划状态与每周时间分配")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_list = sub.add_parser("list")
    p_list.add_argument("--json", action="store_true", help="输出 JSON")
    p_list.add_argument("--week-offset", type=int, default=0, choices=[-1, 0, 1, 2], help="0=本周，1=下周")
    for name in ("start", "pause", "end", "off", "reopen", "remove"):
        p = sub.add_parser(name)
        p.add_argument("key", help="计划 id 或名称")
    p_auto = sub.add_parser("auto", help="打开/关闭自动规划")
    p_auto.add_argument("state", choices=["on", "off"])
    p_update = sub.add_parser("update")
    p_update.add_argument("key")
    p_update.add_argument("--name")
    p_update.add_argument("--kind")
    p_update.add_argument("--start")
    p_update.add_argument("--end")
    p_update.add_argument("--exam")
    p_update.add_argument("--hours", type=float)
    p_update.add_argument("--priority", type=int)
    p_update.add_argument("--note")
    p_add = sub.add_parser("add")
    p_add.add_argument("--name", required=True)
    p_add.add_argument("--kind", default="other")
    p_add.add_argument("--hours", type=float, default=4)
    p_add.add_argument("--priority", type=int, default=2)
    p_add.add_argument("--start", default="")
    p_add.add_argument("--end", default="")
    p_add.add_argument("--exam", default="")
    p_add.add_argument("--note", default="")
    sub.add_parser("init", help="只在配置文件不存在时创建默认配置").add_argument("--force", action="store_true")

    args = parser.parse_args()
    try:
        if args.cmd == "init":
            if CONFIG.exists() and not args.force:
                print(f"已存在：{CONFIG}")
                return 0
            cfg = json.loads(json.dumps(DEFAULT_CONFIG, ensure_ascii=False))
            save(cfg)
            print(f"已创建 {CONFIG}")
            return 0
        cfg = load()
        if args.cmd == "list":
            return cmd_list(args.json, args.week_offset)
        if args.cmd == "add":
            plan = add_plan(cfg, args)
            save(cfg)
            print(f"已新增计划：{plan['name']}（{plan['id']}），默认未开启")
            return 0
        if args.cmd == "remove":
            plan = find_plan(cfg, args.key)
            if plan.get("state") == "active":
                raise ValueError("进行中的计划不能删除；先暂停或结束")
            cfg["plans"] = [p for p in all_plans(cfg) if p is not plan]
            save(cfg)
            print(f"已删除计划：{plan.get('name')}")
            return 0
        if args.cmd == "update":
            plan = update_plan(cfg, args.key, args)
            validate_plan(plan)
            save(cfg)
            print(f"已更新计划：{plan.get('name')}")
            return 0
        if args.cmd == "auto":
            cfg["auto_plan"] = args.state == "on"
            save(cfg)
            print(f"自动规划：{'开' if cfg['auto_plan'] else '关'}")
            return 0
        target = {"start": "active", "reopen": "active", "pause": "paused", "end": "ended", "off": "off"}[args.cmd]
        plan = set_state(cfg, args.key, target)
        save(cfg)
        print(f"计划「{plan.get('name')}」→ {STATE_LABELS.get(plan.get('state'), plan.get('state'))}")
        return 0
    except Exception as exc:
        print(f"错误：{exc}")
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
