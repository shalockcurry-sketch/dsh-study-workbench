#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""读取驾驶舱导出的 学习档案.json，输出掌握诊断与补强建议。

用法：
    python 诊断.py                     # 读同目录 学习档案.json
    python 诊断.py --file xxx.json     # 指定档案
    python 诊断.py --md                # 同时写 学习诊断.md
"""
import argparse
import json
import re
from datetime import date, datetime, timedelta
from pathlib import Path

TOOL_DIR = Path(__file__).resolve().parent
ROOT = TOOL_DIR.parent

CHAPTERS = [
    ("ch1", "1 建模与框图"), ("ch2", "2 一阶二阶时域"), ("ch3", "3 稳定性与劳斯"),
    ("ch4", "4 稳态误差"), ("ch5", "5 根轨迹"), ("ch6", "6 频域与裕度"),
    ("ch7", "7 校正设计"), ("ch8", "8 离散系统"), ("ch9", "9 状态空间"),
    ("ch10", "10 非线性（选学）"),
]
TOPIC_NAMES = {
    "t01": "传递函数与框图化简", "t02": "梅森增益公式", "t03": "一阶系统时间常数",
    "t04": "二阶指标 σ/tp/ts", "t05": "劳斯判据", "t06": "稳态误差与型别",
    "t07": "根轨迹绘制规则", "t08": "分离点与临界 K", "t09": "Bode 图与相位裕度",
    "t10": "Nyquist 判据", "t11": "超前/滞后校正", "t12": "PID 三项作用",
    "t13": "z 变换与脉冲传递函数", "t14": "离散系统稳定性", "t15": "能控性与能观性",
    "t16": "极点配置与观测器", "t17": "描述函数与相平面", "t18": "误差分类与不确定度",
    "t19": "传感器选型", "t20": "信号调理与滤波", "t21": "采样定理与 ADC",
    "t22": "实验数据与最小二乘", "t23": "英语长难句", "t24": "数学一：极限与微分方程",
    "t25": "数学一：线代特征值",
}
INTERVALS = [1, 3, 7, 14, 30, 60]
ASSET = {
    "ch2": "01_step_response.py", "ch5": "04_root_locus.py", "ch6": "03_bode_margins.py",
    "ch7": "02_pid_tuning.py", "ch8": "06_discretization.py", "ch9": "05_state_space.py",
}
MAP_FILE = {
    "ch1": "01-建模与框图", "ch2": "02-一阶二阶时域", "ch3": "03-稳定性与劳斯",
    "ch4": "04-稳态误差", "ch5": "05-根轨迹", "ch6": "06-频率响应",
    "ch7": "07-校正设计", "ch8": "08-离散系统", "ch9": "09-状态空间", "ch10": "10-非线性",
}


def parse_wrong_ch(ch_name):
    m = re.search(r"第\s*(\d+)\s*章", str(ch_name))
    return f"ch{m.group(1)}" if m else None


def kind(st):
    return ["未学", "学过·不能讲", "能讲"][st] if 0 <= st <= 2 else "未学"


def main():
    ap = argparse.ArgumentParser(description="控制学习工作台 · 掌握诊断")
    ap.add_argument("--file", default=str(TOOL_DIR / "学习档案.json"), help="学习档案 JSON")
    ap.add_argument("--md", action="store_true", help="同时写出 学习诊断.md")
    ap.add_argument("--today", default=None, help="指定今天（YYYY-MM-DD），默认本机日期")
    args = ap.parse_args()

    path = Path(args.file)
    if not path.exists():
        print(f"[x] 找不到 {path}")
        print("    先打开 学习驾驶舱.html → 总览 → 导出学习档案，把 JSON 放到 05-工具\\学习档案.json")
        raise SystemExit(1)

    data = json.loads(path.read_text(encoding="utf-8"))
    progress = data.get("progress") or {}
    wrongs = data.get("wrongs") or []
    reviews = data.get("reviews") or {}
    plan = data.get("plan") or []
    today = date.fromisoformat(args.today) if args.today else date.today()

    # 错题按章计数
    wrong_by_ch = {cid: 0 for cid, _ in CHAPTERS}
    for w in wrongs:
        cid = parse_wrong_ch(w.get("ch", ""))
        if cid in wrong_by_ch:
            wrong_by_ch[cid] += 1

    # 薄弱分
    rank = []
    for cid, name in CHAPTERS:
        st = int(progress.get(cid, 0))
        score = (2 - st) * 12 + wrong_by_ch[cid] * 3
        rank.append({"id": cid, "name": name, "st": st, "wrong": wrong_by_ch[cid], "score": score})
    rank.sort(key=lambda x: (-x["score"], x["id"]))
    total = len(CHAPTERS) * 2
    got = sum(int(progress.get(cid, 0)) for cid, _ in CHAPTERS)
    pct = round(got / total * 100)

    # 逾期复习
    overdue = []
    for tid, r in reviews.items():
        try:
            stage = int(r.get("stage", 0))
            last = date.fromisoformat(str(r.get("last")))
        except (ValueError, TypeError):
            continue
        if stage >= 6:
            continue
        due = last + timedelta(days=INTERVALS[min(stage, 5)])
        if due < today:
            overdue.append({"name": TOPIC_NAMES.get(tid, tid), "stage": stage + 1, "due": due, "late": (today - due).days})

    lines = []
    lines.append("# 学习诊断")
    lines.append("")
    lines.append(f"> 数据：`{path.name}`，导出时间 {str(data.get('exported_at', '未知'))[:10]}；诊断日 {today.isoformat()}。")
    lines.append(f"> 十章掌握度 **{pct}%**（能讲=2 分）；错题 **{len(wrongs)}** 道；复习逾期 **{len(overdue)}** 项。")
    lines.append("")
    lines.append("## 十章状态")
    lines.append("")
    lines.append("| 章节 | 状态 | 错题 | 薄弱分 |")
    lines.append("|---|---|---|---|")
    for c in rank:
        lines.append(f"| {c['name']} | {kind(c['st'])} | {c['wrong']} | {c['score']} |")
    lines.append("")
    lines.append("## 最该补的三章")
    lines.append("")
    for i, c in enumerate(rank[:3], 1):
        reason = []
        if c["st"] == 0:
            reason.append("未开始")
        elif c["st"] == 1:
            reason.append("学过但讲不清")
        if c["wrong"]:
            reason.append(f"本章错 {c['wrong']} 题")
        lines.append(f"{i}. **{c['name']}**（薄弱分 {c['score']}）—— {'、'.join(reason) or '优先级来自状态'}。")
        lines.append(f"   - 看 `01-自动控制原理\\思维导图\\{MAP_FILE.get(c['id'], c['id'])}.png` + `章节精华.md`；")
        lines.append(f"   - 做 `计算题.md` 对应题 + `题库.md` 本章题 5 道；")
        if c["id"] in ASSET:
            lines.append(f"   - 跑 `02-仿真实验\\{ASSET[c['id']]}`，改一个参数看结论怎么变；")
        lines.append("   - 验收：合书复述 5 行 + 抽 5 题正确率 ≥80%。")
    lines.append("")
    if overdue:
        lines.append("## 逾期复习（先补这些）")
        lines.append("")
        for o in sorted(overdue, key=lambda x: -x["late"]):
            lines.append(f"- {o['name']}（第 {o['stage']}/6 轮，逾期 {o['late']} 天，原定 {o['due'].isoformat()}）")
        lines.append("")
    else:
        lines.append("## 逾期复习")
        lines.append("")
        lines.append("今天没有逾期项。")
        lines.append("")
    if plan:
        done = sum(1 for p in plan if isinstance(p, dict) and p.get("done"))
        lines.append(f"## 7 天补强计划：已完成 {done}/{len(plan)}")
        lines.append("")
        for p in plan:
            if not isinstance(p, dict):
                continue
            mark = "x" if p.get("done") else " "
            lines.append(f"- [{mark}] 第 {p.get('day', '?')} 天 · {p.get('ch', '')}：{p.get('task', '')}")
        lines.append("")
    lines.append("## 下一步（按顺序做，不要贪多）")
    lines.append("")
    lines.append("1. 今天：补最弱一章的导图 + 5 道题；")
    lines.append("2. 明天：把逾期复习清完，错题按 C/M/J/A/R/T 标错因；")
    lines.append("3. 第 7 天：做 8 道混章题，正确率 <70% 就重跑一次诊断。")
    lines.append("")

    text = "\n".join(lines)
    print(text)
    if args.md:
        out = TOOL_DIR / "学习诊断.md"
        out.write_text(text, encoding="utf-8")
        print(f"[ok] 已写 {out}")


if __name__ == "__main__":
    main()
