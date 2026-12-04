#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
把控制学习工作台的科目映射成 StudyMate 能识别的 .learning 科目骨架。

只做“接线”，不改工作台台账：
- 读取 05-工具/科目配置.json 的 long / sprint 科目；
- 在工作台根目录的 .learning/subjects/<slug>/ 下补齐 StudyMate 必需文件；
- 已存在 curriculum.yaml 的科目一律跳过，绝不覆盖真实课程；
- 已有文件也不覆盖，只补缺失项。

用法：
    python 05-工具/studymate_bridge.py
    python 05-工具/studymate_bridge.py --dry-run
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import date
from pathlib import Path

WORKSPACE = Path(os.environ.get("CONTROL_WORKBENCH_ROOT") or Path(__file__).resolve().parents[1])
CONFIG = WORKSPACE / "05-工具" / "科目配置.json"
LEARNING = WORKSPACE / ".learning"
SUBJECTS = LEARNING / "subjects"

# 工作台科目 id -> (slug, 资源目录说明, 状态)
SUBJECT_META = {
    "math": ("math", "数学一", "06-笔记 中的数学笔记；05-工具/计算题.md、题库.md", "进行中"),
    "english": ("english", "英语一", "06-笔记 中的英语笔记；历年真题与词汇记录", "进行中"),
    "auto": ("auto", "自动控制原理", "01-自动控制原理/知识地图.md、错题本.md；02-仿真实验", "进行中"),
    "measure": ("measure", "测控基础", "03-测控基础/实验数据记录表.md 与思维导图", "进行中"),
    "final-auto": ("final-auto", "期末冲刺·自控", "01-自动控制原理/知识地图.md、错题本.md；05-工具/题库.md", "暂停"),
    "mock": ("mock", "真题模考", "05-工具/题库.md、计算题.md；历年真题记录", "暂停"),
    "reinterview": ("reinterview", "复试准备", "04-科研/阅读清单.md；06-笔记 中的复试与英语口语材料", "暂停"),
}

SHARED_MEMORY = """# 学习者记忆 —— 跨科目、跨会话的共享记忆。
#
# 按下面的分节增补与修正，不做整篇重写；每条一行，写在对应的键下面。
# 这份文件是这个 Agent 随人调整的地方：讲法偏好写在这里，优先级高于任何通用指引。

我是谁:
  现有技能: []
  各领域当前水平: []

教学偏好:
  有效的讲法: []
  容易烦躁的: []
  例子偏好: []

学习习惯:
  可投入时间: []
  节奏: []
  常见卡点: []

# 积累 —— 换一门课还成立的做法与事实。
积累: {}
"""

SUBJECT_MEMORY = """# 科目记忆 —— 只对这门课成立的做法与事实。
#
# 一条 = 中文键 + 一句话：键是索引，话要能泛化、不绑当前节点。
积累: {}
"""


def read_subjects() -> list[dict]:
    data = json.loads(CONFIG.read_text(encoding="utf-8"))
    out: list[dict] = []
    for group in ("long", "sprint"):
        for item in data.get(group, []):
            subject_id = str(item.get("id", "")).strip()
            if subject_id not in SUBJECT_META:
                continue
            slug, name, resources, status = SUBJECT_META[subject_id]
            out.append({
                "id": subject_id,
                "slug": slug,
                "name": name,
                "resources": resources,
                "status": status,
                "window": f"{item.get('from', '')} ~ {item.get('to', '')}".strip(" ~"),
                "note": str(item.get("note", "")).strip(),
            })
    return out


def write_if_missing(path: Path, text: str, dry_run: bool, changes: list[str]) -> None:
    if path.exists():
        return
    changes.append(str(path))
    if not dry_run:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8", newline="\n")


def yaml_dump(obj: dict) -> str:
    # JSON 是合法 YAML；用 UTF-8 保留中文，读侧按 YAML 子集解析。
    return json.dumps(obj, ensure_ascii=False, indent=2) + "\n"


def subject_files(item: dict) -> dict[str, str]:
    slug = item["slug"]
    name = item["name"]
    resources = item["resources"]
    window = item["window"]
    note = item["note"] or "由控制学习工作台统一维护"
    goal = f"把「{name}」的工作台资料接成一个可打开、可继续的学习入口；{note}"
    if window:
        goal += f"（窗口：{window}）"

    curriculum = {
        "nodes": [{
            "id": "workbench-overview",
            "title": "工作台总览",
            "kind": "概念",
            "objective": f"说清「{name}」在工作台里的资料位置、当前阶段与下一步，并能从本页打开对应文件",
            "problem": "StudyMate 与工作台的学习记录尚未合并，先建立可追溯的入口，避免两套事实各说各话",
            "prerequisites": [],
            "concepts": ["工作台目录", "科目配置", "学习规划"],
            "resources": [
                {"title": "学习总规划", "type": "article"},
                {"title": "科目配置", "type": "article"},
                {"title": "复习台账", "type": "article"},
            ],
            "practice": f"打开 00-规划/学习总规划.md 和 05-工具/科目配置.json，为「{name}」写一句本周可验收的目标",
            "pitfalls": ["把 StudyMate 进度与工作台台账当成两套事实，不互相对照"],
            "realworld": "把分散的笔记、题库、仿真和复习台账收进一个入口",
            "status": "未开始",
        }],
        "edges": [],
    }
    progress = {
        "updated_at": f"{date.today().isoformat()}T00:00:00+08:00",
        "nodes": {},
        "project": {"current": ""},
    }
    subject = {
        "name": name,
        "slug": slug,
        "goal": goal,
        "created_at": date.today().isoformat(),
        "status": item["status"],
    }

    lesson = f"""# {name} · 工作台总览

这个节点不是一门从零开始的课程，而是 StudyMate 与控制学习工作台之间的入口。它只负责把「{name}」已有的资料位置、当前阶段和下一步摆在一起；真正的学习记录仍以工作台台账为准。

## 资料在哪

{resources}

## 工作台入口

- 总规划：`00-规划/学习总规划.md`
- 科目与窗口：`05-工具/科目配置.json`
- 复习台账：`05-工具/复习记录.csv`
- 题库：`05-工具/题库.md`
- 计算题：`05-工具/计算题.md`
- 错题本：`01-自动控制原理/错题本.md`

## 使用方式

1. 先看总规划里本阶段的主题，再看科目配置里的时间窗口与配额。
2. 当天的复习与错题以 `复习调度.py due`、`错题重做.py due` 的输出为准。
3. 在 StudyMate 里新建笔记时，可以绑定到本页所属科目；笔记正文仍由你掌握，不自动改写工作台文件。

> 本页由 `05-工具/studymate_bridge.py` 生成；如果已经有真实课程大纲，脚本会跳过整个科目，不会覆盖。
"""
    mission = f"""# {name} · 学习使命

## 目标

{goal}

## 约束

- 工作台根目录：`$env:CONTROL_WORKBENCH_ROOT`
- 本文件由 `05-工具/studymate_bridge.py` 生成；要改目标，先改 `05-工具/科目配置.json` 或本脚本。
- 不把 StudyMate 的进度和工作台台账混成一套数字；两边各自记录，交叉核对。

## 下一步

打开 `00-规划/学习总规划.md`，找到「{name}」当前阶段，写一句本周验收标准。
"""
    resources_md = f"""# {name} · 资源

## 工作台内

{resources}

## 通用

- `00-规划/学习总规划.md`
- `05-工具/科目配置.json`
- `05-工具/复习记录.csv`
- `05-工具/题库.md`
- `05-工具/计算题.md`
- `01-自动控制原理/错题本.md`
"""
    glossary = f"""# {name} · 术语表

## 待掌握

- 
"""
    return {
        "subject.yaml": yaml_dump(subject),
        "curriculum.yaml": yaml_dump(curriculum),
        "progress.yaml": yaml_dump(progress),
        "MISSION.md": mission,
        "RESOURCES.md": resources_md,
        "GLOSSARY.md": glossary,
        "MEMORY.yaml": SUBJECT_MEMORY,
        "lessons/0001-workbench-overview.md": lesson,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true", help="只报告将要写哪些文件")
    args = parser.parse_args()

    if not CONFIG.exists():
        print(f"缺少科目配置：{CONFIG}")
        return 2
    items = read_subjects()
    if not items:
        print("科目配置里没有可映射的科目")
        return 2

    changes: list[str] = []
    write_if_missing(LEARNING / "MEMORY.yaml", SHARED_MEMORY, args.dry_run, changes)

    skipped: list[str] = []
    for item in items:
        subject_dir = SUBJECTS / item["slug"]
        if (subject_dir / "curriculum.yaml").exists():
            skipped.append(item["slug"])
            continue
        for rel, text in subject_files(item).items():
            write_if_missing(subject_dir / rel, text, args.dry_run, changes)

    print(f"工作台：{WORKSPACE}")
    print(f"映射科目：{len(items)} 个；跳过已有大纲：{len(skipped)} 个")
    if skipped:
        print("跳过：" + "、".join(skipped))
    print(f"待写文件：{len(changes)} 个")
    for path in changes:
        print("  " + path)
    if args.dry_run:
        print("dry-run：没有写盘")
    else:
        print("完成。打开 StudyMate「学习」或笔记的科目绑定即可看到这些科目。")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
