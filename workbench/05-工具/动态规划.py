#!/usr/bin/env python3
# 动态周计划生成器
# 只对“用户主动开启且落在本周时间窗内”的计划自动排程；没有启用计划时直接跳过，
# 不写 00-规划\动态周计划.md，也不更新 学习总规划.md 的自动摘要。
# 多个启用计划各自生成任务，并按申请时长 × 优先级分配每周容量。
#
# 用法：
#   python 05-工具\动态规划.py             # 生成当前周（周一~周日）
#   python 05-工具\动态规划.py --next-week # 周日复盘时生成下一周
#
# 输出：00-规划\动态周计划.md；stdout 打印摘要，供定时任务转述。

from __future__ import annotations

import argparse
import importlib.util
import json
import os
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import 工作台配置 as wbcfg  # noqa: E402

_PRIMARY = wbcfg.primary_subject()
SUBJECT_DIR = _PRIMARY["dir"]
SUBJECT_NAME = _PRIMARY["name"]
DASH = HERE / "看板数据.json"
PLAN_CONFIG = Path(os.environ.get("STUDY_PLAN_CONFIG", HERE / "规划配置.json"))
OUT = Path(os.environ.get("STUDY_PLAN_OUT", ROOT / "00-规划" / "动态周计划.md"))
KNOWLEDGE = ROOT / SUBJECT_DIR / "知识地图.md"
WRONG_BOOK = ROOT / _PRIMARY["wrong_book"]

START_MARK = "<!-- AUTO-PLAN:START -->"
END_MARK = "<!-- AUTO-PLAN:END -->"
MASTER = Path(os.environ.get("STUDY_PLAN_MASTER", ROOT / "00-规划" / "学习总规划.md"))
MASTER_START = "<!-- AUTO-SUMMARY:START -->"
MASTER_END = "<!-- AUTO-SUMMARY:END -->"
MANUAL_SECTION = (
    "## 手写备注（自动任务不改）\n\n"
    "- 这周实际执行后，在这里补：哪天做了什么、卡在哪、下周要砍什么。\n"
)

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
LIGHT_DAY_LABELS = {"sunday": "周日", "saturday": "周六"}


def read_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def read_text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""


def week_bounds(offset: int = 0) -> tuple[date, date]:
    today = date.today()
    monday = today - timedelta(days=today.weekday()) + timedelta(days=7 * offset)
    return monday, monday + timedelta(days=6)


def cn_date(d: date) -> str:
    return f"{d.year}-{d.month:02d}-{d.day:02d}"


def load_planning_module():
    path = HERE / "规划.py"
    if not path.exists():
        return None
    spec = importlib.util.spec_from_file_location("cwb_planning", path)
    if spec is None or spec.loader is None:
        return None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def plan_context(week_start: date, week_end: date) -> dict:
    module = load_planning_module()
    if module is None or not PLAN_CONFIG.exists():
        return {
            "available": False,
            "all": [],
            "active": [],
            "allocation": {},
            "capacity": 0.0,
            "plan_capacity": 0.0,
            "round_to": 0.5,
            "rhythm": dict(DEFAULT_RHYTHM),
            "coursework_reserve": 0.0,
            "coursework_active": False,
            "coursework_allocated": 0.0,
        }
    cfg = module.load()
    active = [module.normalize_plan(dict(item)) for item in module.active_plans(cfg, week_start, week_end)]
    settings = cfg.get("settings") or {}
    capacity = float(settings.get("weekly_capacity_hours") or module.DEFAULT_CAPACITY)
    round_to = float(settings.get("round_to") or module.DEFAULT_ROUND)
    rhythm = dict(DEFAULT_RHYTHM)
    for key, value in (settings.get("weekly_rhythm") or {}).items():
        if key in rhythm and value is not None:
            rhythm[key] = value
    other_active = [plan for plan in active if str(plan.get("kind") or "") == "other"]
    coursework_reserve = max(0.0, float(rhythm.get("coursework_reserve_hours") or 0))
    # 没有「其他科目」计划时，先把课程作业保底从主考试容量里扣掉，避免周计划把整周吃满。
    if hasattr(module, "capacity_for_plans"):
        plan_capacity, coursework_reserve = module.capacity_for_plans(active, capacity, cfg)
    else:
        plan_capacity = capacity if other_active else max(0.0, capacity - coursework_reserve)
    allocation = module.allocate_hours(active, plan_capacity, round_to)
    coursework_allocated = sum(float(allocation.get(plan.get("id"), 0) or 0) for plan in other_active)
    all_plans = [module.normalize_plan(dict(item)) for item in module.all_plans(cfg)]
    return {
        "available": True,
        "all": all_plans,
        "active": active,
        "allocation": allocation,
        "capacity": capacity,
        "plan_capacity": plan_capacity,
        "round_to": round_to,
        "rhythm": rhythm,
        "coursework_reserve": coursework_reserve,
        "coursework_active": bool(other_active),
        "coursework_allocated": coursework_allocated,
    }


def parse_knowledge() -> list[dict]:
    rows: list[dict] = []
    for line in read_text(KNOWLEDGE).splitlines():
        line = line.strip()
        if not line.startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) < 6 or not cells[0].isdigit():
            continue
        status = cells[-1]
        if status not in ("未学", "学过", "能讲"):
            continue
        rows.append({"num": int(cells[0]), "name": cells[1], "status": status})
    rows.sort(key=lambda item: item["num"])
    return rows


def parse_wrong_rows() -> list[dict]:
    rows: list[dict] = []
    in_table = False
    for line in read_text(WRONG_BOOK).splitlines():
        if line.strip().startswith("## "):
            in_table = line.strip() == "## 记录表"
            continue
        if not in_table or not line.strip().startswith("|"):
            continue
        cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
        if len(cells) < 7:
            continue
        if cells[0] in ("日期", "") or cells[2] in ("题目一句话", ""):
            continue
        if all(cell in ("", "-", "---", ":---") for cell in cells):
            continue
        rows.append({"date": cells[0], "source": cells[1], "title": cells[2], "code": cells[3]})
    return rows


def dashboard_minutes(data: dict, start: date, end: date) -> int:
    total = 0
    for week in data.get("checkin", {}).get("weeks", []) or []:
        for day in week or []:
            try:
                day_date = date.fromisoformat(str(day.get("date", "")))
            except Exception:
                continue
            if start <= day_date <= end:
                total += int(day.get("minutes") or 0)
    return total


def subject_summary(data: dict) -> tuple[list[str], list[str]]:
    subjects = data.get("subjects", {}) or {}
    long_items = []
    for item in subjects.get("long", []) or []:
        state = "已暂停" if item.get("paused") else f"{item.get('hours_week', 0):g}/{item.get('hours_per_week', 0):g} h"
        long_items.append(f"{item.get('name', '')}（{state}）")
    sprint_items = []
    for item in subjects.get("sprint", []) or []:
        sprint_items.append(
            f"{item.get('name', '')}（{item.get('state', '')}，{item.get('done', 0)}/{item.get('total', 0)} {item.get('unit', '')}）"
        )
    return long_items, sprint_items


def choose_focus(knowledge: list[dict], review: dict, wrong: dict, checkin: dict) -> tuple[str, list[dict]]:
    unlearned = [item for item in knowledge if item["status"] == "未学"]
    learned = [item for item in knowledge if item["status"] == "学过"]
    if int(checkin.get("days_total") or 0) == 0 and not learned:
        return "先建立进度基线", unlearned[:3]
    if int(review.get("due") or 0) > 0:
        return "先清到期复习", unlearned[:2]
    if int(wrong.get("due") or 0) > 0:
        return "错题回炉优先", unlearned[:2]
    if learned:
        return f"把「{learned[0]['name']}」推到能讲", learned[:2]
    if unlearned:
        return f"推进第 {unlearned[0]['num']} 章：{unlearned[0]['name']}", unlearned[:2]
    return "阶段验收与输出", []


def build_actions(gap: bool, focus_chapters: list[dict], review: dict) -> list[dict]:
    if gap:
        return [
            {
                "title": "建基线（30 min）",
                "body": f"打开 `05-工具\\学习驾驶舱.html`（如果当前专业包提供），把已学章节在 `{SUBJECT_DIR}\\知识地图.md` 标成「学过 / 能讲」；没有驾驶舱就直接改 Markdown。",
                "accept": "`学习档案.json` 存在；知识地图不再全是「未学」，或你能明确说出“这周确实还没开始”。",
                "hours": 0.5,
            },
            {
                "title": "数学主线（3 × 60 min）",
                "body": "按 P0 要求做课本/作业，每次 10 道独立题，错题只记错因。",
                "accept": "10 道题有独立过程；不会的题能归到「概念 / 计算 / 审题 / 方法」之一。",
                "hours": 3.0,
            },
            {
                "title": f"{SUBJECT_NAME}第 1 章（2 × 60 min）",
                "body": f"看 `{SUBJECT_DIR}\\知识地图.md` 第 1 章，完成教材例题或 3 道基础题，写 3 行「做了什么 → 观察到什么 → 怎么解释」。",
                "accept": "能不看书画出这一章的结构图，回答「解决什么 / 凭什么 / 何时失效」三问。",
                "hours": 2.0,
            },
        ]
    chapter = focus_chapters[0] if focus_chapters else None
    if chapter:
        learn_body = f"第 {chapter['num']} 章「{chapter['name']}」，先看导图再做题。"
    else:
        learn_body = "按知识地图下一个「未学」章节推进，先看导图再做题。"
    return [
        {
            "title": "复习（15 min/天）",
            "body": f"先清到期项；当前到期 {int(review.get('due') or 0)} 项，按 `复习调度.py due` 的顺序做主动回忆。",
            "accept": "每项合书回忆后按 again/hard/good/easy 当场评档，不把“忘了”记成 hard。",
            "hours": 1.75,
        },
        {
            "title": "新学（45 min × 2）",
            "body": learn_body,
            "accept": "能讲 3 分钟；讲不清就回到「学过」，不要往后翻。",
            "hours": 1.5,
        },
        {
            "title": "输出（20 min × 2）",
            "body": "做 2 道典型题或写 5 行结论；错题当天写进错题本。",
            "accept": "有一份能拿给别人看的输出（题解 / 图 / 5 行结论）。",
            "hours": 0.67,
        },
    ]


def plan_window(plan: dict) -> str:
    start = plan.get("start") or ""
    end = plan.get("end") or ""
    if start and end:
        return f"{start} ~ {end}"
    if start:
        return f"{start} 起"
    if end:
        return f"至 {end}"
    return "未设日期"


def plan_state_label(plan: dict) -> str:
    return {"off": "未开启", "active": "进行中", "paused": "已暂停", "ended": "已结束"}.get(
        str(plan.get("state") or "off"), str(plan.get("state") or "未开启")
    )


def plan_meta(plan: dict, allocation: dict) -> str:
    hours = float(plan.get("weekly_hours") or 0)
    allocated = float(allocation.get(plan.get("id"), 0) or 0)
    return f"本周分配 **{allocated:g} h** / 申请 {hours:g} h · {plan_window(plan)}"


def build_cet6_actions(allocated: float) -> list[dict]:
    budget = max(1.0, allocated)
    return [
        {
            "title": f"词汇与听力（约 {budget * 0.35:.1f} h）",
            "body": "每天 15 min 词汇主动回忆；安排 2 次 20 min 六级听力精听：先做题，再听写错句，最后跟读。",
            "accept": "本周词表能默写 ≥80%；听力错点能归为「词汇 / 连读 / 走神 / 题型」之一。",
            "hours": budget * 0.35,
        },
        {
            "title": f"阅读与翻译（约 {budget * 0.4:.1f} h）",
            "body": "做 2 篇六级真题阅读，限时完成后逐题标原文依据；翻译 1 段，先自己写再对照参考。",
            "accept": "每道错题能指出是定位错、同义替换没认出，还是句子结构没拆开。",
            "hours": budget * 0.4,
        },
        {
            "title": f"写作与限时（约 {budget * 0.25:.1f} h）",
            "body": "写 1 篇作文并留 10 min 自改；周末做 1 次 30 min 单题型限时，记录正确率。",
            "accept": "作文有清晰三段和 3 个可复用句型；限时正确率有数字，不凭感觉。",
            "hours": budget * 0.25,
        },
    ]


def build_other_actions(plan: dict, allocated: float) -> list[dict]:
    subjects = "、".join(str(item) for item in (plan.get("subjects") or []) if str(item).strip()) or "本计划涉及科目"
    note = str(plan.get("note") or "").strip()
    hint = f"计划备注：{note}" if note else "计划备注为空；先在「学习计划」卡的编辑里写清本周任务。"
    return [
        {
            "title": f"主任务（约 {max(1.0, allocated) * 0.5:.1f} h）",
            "body": f"围绕「{subjects}」推进最靠前的一项作业/章节/比赛任务。{hint}",
            "accept": "能交出一个可见产物：作业页、代码、实验记录或一页笔记；不是“看过了”。",
            "hours": max(1.0, allocated) * 0.5,
        },
        {
            "title": f"复习与补漏（约 {max(1.0, allocated) * 0.3:.1f} h）",
            "body": "把上周错题/老师反馈/未交作业列成清单，先清最影响成绩的 1–2 项。",
            "accept": "清单里至少 1 项从“未处理”变成“已订正/已提交”。",
            "hours": max(1.0, allocated) * 0.3,
        },
        {
            "title": f"验收（约 {max(1.0, allocated) * 0.2:.1f} h）",
            "body": "用 10 分钟复述本周做了什么、还缺什么，并把下一步写回计划备注。",
            "accept": "下周能直接接着做，不需要重新回忆上下文。",
            "hours": max(1.0, allocated) * 0.2,
        },
    ]


def plan_actions(plan: dict, allocated: float, gap: bool, focus_chapters: list[dict], review: dict) -> list[dict]:
    kind = str(plan.get("kind") or "other")
    if kind == "kaoyan":
        return build_actions(gap, focus_chapters, review)
    if kind == "cet6":
        return build_cet6_actions(allocated)
    return build_other_actions(plan, allocated)


def build_rhythm_section(context: dict, week_start: date, week_end: date, heading: str = "## 课程与休息（硬约束）") -> list[str]:
    rhythm = context.get("rhythm") or DEFAULT_RHYTHM
    reserve = float(context.get("coursework_reserve") or 0)
    allocated = float(context.get("coursework_allocated") or 0)
    light_day = str(rhythm.get("light_day") or "sunday")
    light_label = LIGHT_DAY_LABELS.get(light_day, "周日")
    light_date = week_end if light_day == "sunday" else week_start + timedelta(days=5)
    lines = [heading, ""]
    lines.append(
        f"- **本科课程优先**：本周至少留 **{reserve:g} h** 给课程作业/实验报告/课程复习；"
        "课程 DDL 和课程考试优先于主考试新学，冲突时先保课程。"
    )
    if reserve > 0:
        lines.append(
            f"- **本周课程任务**：从课程作业/实验报告里选最靠前的 1 项，拆成 2 次、每次约 {reserve / 2:g} h；"
            "没有 DDL 时优先补最薄弱的课程。"
        )
    if context.get("coursework_active"):
        lines.append(
            f"- **其他科目计划**：已开启，用它承接课程任务；本周分配 **{allocated:g} h**，不并进主考试三件事。"
        )
        if allocated + 0.01 < reserve:
            lines.append(
                f"- ⚠ 其他科目只分到 {allocated:g} h，低于保底 {reserve:g} h；先砍主考试新学，把差额补回课程。"
            )
    else:
        lines.append(
            f"- **其他科目计划未开启**：这 {reserve:g} h 仍预留给课程作业，不挪给主考试；"
            "可在「学习计划」里开启「其他科目」承接。"
        )
    lines.append(
        f"- **周末**：{cn_date(light_date)}（{light_label}）为轻量日，最多 **{float(rhythm.get('light_day_max_hours') or 2):g} h**，"
        "只做复习/错题/周复盘，不排新章节；周六至少留 "
        f"**{float(rhythm.get('weekend_rest_hours') or 4):g} h** 休息、运动或陪家人。"
    )
    lines.append(
        f"- **法定节假日**：放假日按 **{float(rhythm.get('holiday_factor') or 0.5):.0%}** 量，只做复习/错题/轻输出，"
        "不排新章；调休上班日按工作日；具体放假日期以国务院办公厅当年通知为准。"
    )
    lines.append(
        f"- **每日上限**：工作日 ≤ **{float(rhythm.get('max_weekday_hours') or 4):g} h**、"
        f"周末 ≤ **{float(rhythm.get('max_weekend_hours') or 6):g} h**；每 90 min 休息 10 min，"
        f"睡眠 ≥ **{float(rhythm.get('min_sleep_hours') or 7):g} h**。"
    )
    lines.append("- **课程考试前 2 周**：主考试降到维持模式（数学 1 h + 复习 30 min/天），其余给课程；绩点不能崩。")
    lines.append("")
    return lines


def build_overview(context: dict) -> list[str]:
    active = context.get("active") or []
    allocation = context.get("allocation") or {}
    lines = ["## 启用计划与时间分配", "", "| 计划 | 周期 | 申请 | 本周分配 | 优先级 |", "|---|---|---:|---:|---:|"]
    for plan in active:
        lines.append(
            f"| {plan.get('name', '')} | {plan_window(plan)} | {float(plan.get('weekly_hours') or 0):g} h | "
            f"{float(allocation.get(plan.get('id'), 0) or 0):g} h | {int(plan.get('priority') or 3)} |"
        )
    lines.append("")
    total_ask = sum(float(p.get("weekly_hours") or 0) for p in active)
    total_alloc = sum(float(allocation.get(p.get("id"), 0) or 0) for p in active)
    reserve = float(context.get("coursework_reserve") or 0)
    lines.append(
        f"> 本周容量 **{context.get('capacity', 0):g} h**；其中课程/作业保底 **{reserve:g} h**；"
        f"启用 {len(active)} 个计划，申请合计 {total_ask:g} h，实际分配 {total_alloc:g} h。"
    )
    if total_ask > float(context.get("plan_capacity") or context.get("capacity") or 0):
        lines.append("> 申请超过可分配容量（总容量扣除课程保底后），按“申请时长 × 优先级”缩放；单项不超过自己的申请时长，余量不硬塞。")
    paused = [p for p in context.get("all") or [] if p.get("state") != "active"]
    if paused:
        lines.append("> 未参与本周自动规划：" + "、".join(f"{p.get('name')}（{plan_state_label(p)}）" for p in paused) + "。")
    lines.append("")
    return lines


def build_plan_section(
    plan: dict,
    context: dict,
    gap: bool,
    focus_chapters: list[dict],
    review: dict,
) -> list[str]:
    allocation = context.get("allocation") or {}
    allocated = float(allocation.get(plan.get("id"), 0) or 0)
    lines = [f"## 计划：{plan.get('name', '')}", ""]
    lines.append(f"> {plan_meta(plan, allocation)} · 优先级 {int(plan.get('priority') or 3)}")
    note = str(plan.get("note") or "").strip()
    if note:
        lines.append(f"> 备注：{note}")
    lines.append("")
    lines.append("### 本周三件事（不超过 3 件）")
    lines.append("")
    actions = plan_actions(plan, allocated, gap, focus_chapters, review)
    for index, action in enumerate(actions, 1):
        lines.append(f"{index}. **{action['title']}**：{action['body']}")
        lines.append(f"   - 验收：{action['accept']}")
    planned = sum(float(action.get("hours") or 0) for action in actions)
    if allocated - planned >= 0.5:
        lines.append("")
        lines.append(
            f"> 三件事合计约 **{planned:g} h**；剩余 **{allocated - planned:g} h** 作为机动补进度，"
            "优先补本周未完成项或错题回炉，不另加第四件事。"
        )
    elif planned - allocated >= 0.5:
        lines.append("")
        lines.append(f"> 三件事合计约 **{planned:g} h**，超过本周分配 **{allocated:g} h**；先保前两件，第三件按余量砍。")
    lines.append("")
    return lines


def build_block(
    week_start: date,
    week_end: date,
    report_start: date | None = None,
    report_end: date | None = None,
    report_label: str = "本周",
    plan_label: str = "本周",
    context: dict | None = None,
) -> str:
    context = context or plan_context(week_start, week_end)
    report_start = report_start or week_start
    report_end = report_end or week_end
    data = read_json(DASH, {})
    knowledge = parse_knowledge()
    wrong_rows = parse_wrong_rows()
    checkin = data.get("checkin", {}) or {}
    review = data.get("review", {}) or {}
    wrong = data.get("wrong", {}) or {}
    phase = data.get("phase", {}) or {}
    weak_points = data.get("weak_points", {}) or {}
    long_subjects, sprint_items = subject_summary(data)

    week_minutes = dashboard_minutes(data, report_start, report_end)
    status_counts = {key: sum(1 for item in knowledge if item["status"] == key) for key in ("未学", "学过", "能讲")}
    wrong_total = len(wrong_rows)
    code_counts: dict[str, int] = {}
    for row in wrong_rows:
        code = row["code"] or "?"
        code_counts[code] = code_counts.get(code, 0) + 1
    top_code = max(code_counts.items(), key=lambda item: item[1])[0] if code_counts else ""
    focus, focus_chapters = choose_focus(knowledge, review, wrong, checkin)
    gap = int(checkin.get("days_total") or 0) == 0 and int(review.get("total") or 0) == 0 and wrong_total == 0
    has_kaoyan = any(str(p.get("kind")) == "kaoyan" for p in context.get("active") or [])

    lines: list[str] = []
    lines.append(START_MARK)
    lines.append("# 动态周计划（自动生成）")
    lines.append("")
    lines.append(f"> 生成时间：{datetime.now().strftime('%Y-%m-%d %H:%M')} · 覆盖：**{cn_date(week_start)}（周一）~ {cn_date(week_end)}（周日）**")
    lines.append("> 数据源：`看板数据.json`、`知识地图.md`、`错题本.md`、`科目配置.json`、`规划配置.json`；只改本标记区，手写备注保留。")
    lines.append("> 自动规划仅覆盖「进行中且落在本周时间窗内」的计划；暂停/结束/未开启的计划不参与。")
    lines.append("")
    lines.append("## 本周判断")
    lines.append("")
    if phase:
        lines.append(f"- 阶段：**{phase.get('id', '?')} {phase.get('name', '')}**（{phase.get('topic', '')}），已过 {phase.get('day', 0)}/{phase.get('total', 0)} 天。")
        if phase.get("next"):
            nxt = phase["next"]
            lines.append(f"- 下一阶段：{nxt.get('id', '')} {nxt.get('name', '')}，还有 {nxt.get('in_days', 0)} 天。")
    lines.append(f"- 本周重点：**{focus if has_kaoyan else '按启用计划分别推进'}**")
    lines.append(f"- 启用计划：**{'、'.join(p.get('name', '') for p in context.get('active') or [])}**（{len(context.get('active') or [])} 个）")
    if gap:
        lines.append("- 数据状态：**没有打卡、复习和错题记录**，知识地图也没有非「未学」章节；先建基线，不按 10–14 h/周硬排。")
    else:
        lines.append("- 数据状态：已读到部分进度；计划按下面的实际数字调整，不补理想值。")
    lines.append("")
    lines.extend(build_overview(context))
    lines.extend(build_rhythm_section(context, week_start, week_end))
    for plan in context.get("active") or []:
        lines.extend(build_plan_section(plan, context, gap, focus_chapters, review))
    lines.append("## 进度数据（截至生成时）")
    lines.append("")
    lines.append("| 指标 | 当前 | 说明 |")
    lines.append("|---|---:|---|")
    lines.append(f"| 打卡总天数 | {int(checkin.get('days_total') or 0)} | 连续 {int(checkin.get('streak') or 0)} 天 |")
    lines.append(f"| {report_label}学习分钟 | {week_minutes} | 目标按实际执行再定 |")
    lines.append(f"| 复习项 / 到期 | {int(review.get('total') or 0)} / {int(review.get('due') or 0)} | 长期 {int(review.get('long') or 0)}，冲刺 {int(review.get('sprint') or 0)} |")
    lines.append(f"| 错题记录 / 到期 | {wrong_total} / {int(wrong.get('due') or 0)} | 错题本记录表实际行数 |")
    lines.append(f"| 知识地图 未学/学过/能讲 | {status_counts['未学']} / {status_counts['学过']} / {status_counts['能讲']} | 只有「能讲」算过 |")
    lines.append("")
    if weak_points.get("top"):
        top = weak_points["top"][:3]
        lines.append("**最该补的章节**：" + "；".join(f"{item.get('num')}. {item.get('name')}（{item.get('status')}）" for item in top))
        lines.append("")
    lines.append("**科目状态**")
    lines.append("")
    lines.append("- 长期：" + ("；".join(long_subjects) if long_subjects else "未配置"))
    lines.append("- 冲刺：" + ("；".join(sprint_items) if sprint_items else "未配置"))
    lines.append("")
    lines.append("## 调整依据")
    lines.append("")
    if gap:
        lines.append("- 目前没有可计算的完成率，**不编造进度**；先设最低基线，等打卡/复习/错题有记录后再做真正的加减法。")
    if int(review.get("due") or 0) > 0:
        lines.append(f"- 到期复习 {int(review.get('due') or 0)} 项，排在所有新学之前。")
    if int(wrong.get("due") or 0) > 0:
        lines.append(f"- 到期错题 {int(wrong.get('due') or 0)} 道，优先回炉。")
    if top_code:
        lines.append(f"- 错题主因 `{top_code}` 出现 {code_counts[top_code]} 次；本周至少做一次同因专项。")
    paused_long = [item.get("name", "") for item in (data.get("subjects", {}) or {}).get("long", []) or [] if item.get("paused")]
    if paused_long:
        lines.append("- 长期科目当前暂停：" + "、".join(paused_long) + "。如果这是上次测试后忘恢复，先在面板科目卡恢复；如果是主动暂停，保持，不计配额。")
    if gap:
        lines.append("- 本周检查点：打卡 ≥3 天；知识地图至少 1 章从「未学」变成「学过」；能说出 3 个具体卡点。")
    else:
        lines.append("- 本周检查点：按真实记录看「计划完成率 / 复习到期完成率 / 错题复发率」，连续两周低于 70% 就减量，不加时长。")
    lines.append("")
    lines.append("## 计划边界")
    lines.append("")
    lines.append("- 本文件只由 `动态规划.py` 在至少一个计划处于「进行中」时生成；没有启用计划时直接跳过，不覆盖旧文件。")
    lines.append("- 任一计划暂停/结束，只从自动排程中移除它自己；其他计划继续，容量自动重新分配。")
    lines.append("- 科目暂停与计划状态是两套语义：计划决定“是否自动排”，科目暂停决定“是否计入科目配额”，互不自动改写。")
    lines.append("")
    lines.append(END_MARK)
    block = "\n".join(lines)
    if plan_label != "本周":
        block = block.replace("本周", plan_label)
    return block


def build_master_block(
    week_start: date,
    week_end: date,
    report_start: date,
    report_end: date,
    report_label: str,
    plan_label: str,
    context: dict | None = None,
) -> str:
    context = context or plan_context(week_start, week_end)
    data = read_json(DASH, {})
    knowledge = parse_knowledge()
    wrong_rows = parse_wrong_rows()
    checkin = data.get("checkin", {}) or {}
    review = data.get("review", {}) or {}
    wrong = data.get("wrong", {}) or {}
    phase = data.get("phase", {}) or {}
    status_counts = {key: sum(1 for item in knowledge if item["status"] == key) for key in ("未学", "学过", "能讲")}
    focus, focus_chapters = choose_focus(knowledge, review, wrong, checkin)
    gap = int(checkin.get("days_total") or 0) == 0 and int(review.get("total") or 0) == 0 and not wrong_rows
    week_minutes = dashboard_minutes(data, report_start, report_end)
    paused_long = [item.get("name", "") for item in (data.get("subjects", {}) or {}).get("long", []) or [] if item.get("paused")]
    active = context.get("active") or []
    allocation = context.get("allocation") or {}

    lines = [MASTER_START, "## 当前执行摘要（自动生成）", ""]
    lines.append(f"> 更新时间：{datetime.now().strftime('%Y-%m-%d %H:%M')} · 覆盖：**{cn_date(week_start)} ~ {cn_date(week_end)}**")
    lines.append("> 本块由 `05-工具\\动态规划.py` 每周日 20:30 更新；只有至少一个计划进行中时才更新，阶段表、验收标准、院校目标不自动改。")
    lines.append("")
    lines.append("### 现在到哪")
    lines.append("")
    if phase:
        lines.append(f"- 阶段：**{phase.get('id', '?')} {phase.get('name', '')}**（{phase.get('topic', '')}），已过 {phase.get('day', 0)}/{phase.get('total', 0)} 天。")
        if phase.get("next"):
            nxt = phase["next"]
            lines.append(f"- 下一阶段：{nxt.get('id', '')} {nxt.get('name', '')}，还有 {nxt.get('in_days', 0)} 天。")
    lines.append(f"- 数据：打卡 {int(checkin.get('days_total') or 0)} 天（连续 {int(checkin.get('streak') or 0)} 天）；复习 {int(review.get('total') or 0)} 项 / 到期 {int(review.get('due') or 0)}；错题 {len(wrong_rows)} 道；知识地图 能讲 {status_counts['能讲']}/{sum(status_counts.values())}。")
    lines.append(f"- {report_label}学习分钟：{week_minutes}。")
    lines.append(f"- 判断：**{focus}**")
    if gap:
        lines.append("- 当前没有可计算的完成率，**不编造进度**；先建基线，再按记录加减。")
    if paused_long:
        lines.append("- 长期科目暂停：" + "、".join(paused_long) + "；不自动恢复，确认后自己在面板处理。")
    lines.append("")
    lines.append("### 启用计划与分配")
    lines.append("")
    for plan in active:
        lines.append(
            f"- **{plan.get('name', '')}**：本周 {float(allocation.get(plan.get('id'), 0) or 0):g} h / "
            f"申请 {float(plan.get('weekly_hours') or 0):g} h，{plan_window(plan)}。"
        )
    if not active:
        lines.append("- 无。自动规划暂停。")
    lines.append("")
    lines.extend(build_rhythm_section(context, week_start, week_end, "### 课程与休息（硬约束）"))
    lines.append(f"### {plan_label}三件事（按计划，详细版见 `00-规划\\动态周计划.md`）")
    lines.append("")
    for plan in active[:3]:
        allocated = float(allocation.get(plan.get("id"), 0) or 0)
        actions = plan_actions(plan, allocated, gap, focus_chapters, review)
        first = actions[0] if actions else {"title": "按计划推进", "body": "打开计划详情补充任务。"}
        lines.append(f"- **{plan.get('name', '')}**：{first['title']} —— {first['body']}")
    if len(active) > 3:
        lines.append(f"- 其余 {len(active) - 3} 个计划见动态周计划。")
    lines.append("")
    lines.append("### 联动规则")
    lines.append("")
    lines.append("- 只有「进行中」的计划参与自动排程；暂停/结束一个计划不改变其他计划状态。")
    lines.append("- 多计划同时进行时，按申请时长 × 优先级分配每周容量；申请超额时同比缩放，不硬塞。")
    lines.append("- 科目暂停与计划状态互不自动改写；到期复习 > 到期错题 > 新学。")
    lines.append("- 课程作业/实验报告 DDL 与课程考试优先于主考试新学；周日轻量、法定节假日减量、每日限时，冲突时先保课程和休息。")
    lines.append("- 连续两周计划完成率低于 70%，下一周减 20% 任务量，不加时长。")
    lines.append("- 阶段表、P0–P7 验收和院校目标不自动改；要改总纲方向，仍需你确认。")
    lines.append("")
    lines.append(MASTER_END)
    return "\n".join(lines)


def write_master_block(block: str, path: Path = MASTER) -> bool:
    old = read_text(path)
    if not old:
        return False
    if MASTER_START in old and MASTER_END in old:
        before = old.split(MASTER_START, 1)[0]
        after = old.split(MASTER_END, 1)[1]
        text = f"{before}{block}{after}"
    else:
        anchor = "\n## 0. 目标与约束"
        index = old.find(anchor)
        if index >= 0:
            text = f"{old[:index]}\n{block}\n{old[index:]}"
        else:
            text = f"{old.rstrip()}\n\n{block}\n"
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text.rstrip() + "\n", encoding="utf-8")
    os.replace(tmp, path)
    return True


def write_plan(block: str, out_path: Path) -> None:
    old = read_text(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    manual = f"\n\n{MANUAL_SECTION}"
    if START_MARK in old and END_MARK in old:
        before = old.split(START_MARK, 1)[0]
        after = old.split(END_MARK, 1)[1]
        text = f"{before}{block}{after}"
        if "## 手写备注" not in text:
            text = f"{text.rstrip()}{manual}"
    elif old.strip():
        # 已有手写文件但没有标记：保留原文，把自动区块放前面，未来只改标记区。
        text = f"{block}{manual}\n\n{old.lstrip()}"
    else:
        text = f"{block}{manual}"
    tmp = out_path.with_name(out_path.name + ".tmp")
    tmp.write_text(text.rstrip() + "\n", encoding="utf-8")
    os.replace(tmp, out_path)


def main() -> int:
    parser = argparse.ArgumentParser(description="根据启用计划和学习进度生成动态周计划")
    parser.add_argument("--next-week", action="store_true", help="生成下一周的计划（周日复盘用）")
    parser.add_argument("--out", default=str(OUT), help="输出路径（默认 00-规划\\动态周计划.md）")
    args = parser.parse_args()
    start, end = week_bounds(1 if args.next_week else 0)
    if args.next_week:
        report_start, report_end, report_label = start - timedelta(days=7), end - timedelta(days=7), "过去一周"
        plan_label = "下周"
    else:
        report_start, report_end, report_label = start, end, "本周"
        plan_label = "本周"
    context = plan_context(start, end)
    if not context.get("active"):
        print(f"SKIP：没有进行中且落在 {cn_date(start)} ~ {cn_date(end)} 的计划；未写入任何文件，也未更新总纲摘要。")
        if not context.get("available"):
            print("提示：未找到 05-工具\\规划配置.json 或 规划.py。")
        return 0
    block = build_block(start, end, report_start, report_end, report_label, plan_label, context)
    out_path = Path(args.out).resolve()
    write_plan(block, out_path)
    print(f"已生成 {out_path}")
    if out_path == OUT:
        master_block = build_master_block(start, end, report_start, report_end, report_label, plan_label, context)
        if write_master_block(master_block):
            print(f"已更新总纲摘要 {MASTER}")
    print(f"覆盖 {cn_date(start)} ~ {cn_date(end)}")
    print("摘要：")
    for plan in context.get("active") or []:
        print(f"- 计划：{plan.get('name', '')}（本周 {float(context['allocation'].get(plan.get('id'), 0) or 0):g} h）")
    for line in block.splitlines():
        if line.startswith("- 阶段：") or "重点：" in line or line.startswith("- 数据状态："):
            print(line)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

