"""工作台配置：所有脚本共用的科目、目录与考试信息。

配置文件：同目录 工作台配置.json。
设计目标：脚本不写死某个专业；换成法学、机械、临床、计算机都只需要改配置。
旧版工作台没有这个文件时，自动从 01-自动控制原理 / 03-测控基础 推断，保证兼容。
"""
from __future__ import annotations

import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
CFG = HERE / "工作台配置.json"

DEFAULT = {
    "version": 1,
    "name": "DSH 学习工作台",
    "major": "通用",
    "exam": {"name": "目标考试", "date": "", "phases": []},
    "subjects": [
        {
            "id": "major",
            "name": "专业课",
            "dir": "01-专业课",
            "wrong_book": "01-专业课/错题本.md",
            "mindmap_dirs": ["01-专业课/思维导图"],
            "question_bank": "05-工具/题库.md",
            "calc_bank": "05-工具/计算题.md",
        },
        {
            "id": "foundation",
            "name": "基础课",
            "dir": "03-基础课",
            "wrong_book": "03-基础课/错题本.md",
            "mindmap_dirs": ["03-基础课"],
        },
    ],
    "note_subjects": ["未分类", "专业课", "基础课", "数学", "英语", "政治", "科研", "规划", "复盘"],
}


def _read(path: Path):
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else None
    except Exception:
        return None


def _normalize(data: dict) -> dict:
    out = {**DEFAULT, **data}
    subjects = data.get("subjects")
    if not isinstance(subjects, list) or not subjects:
        subjects = DEFAULT["subjects"]
    cleaned = []
    for item in subjects:
        if not isinstance(item, dict) or not item.get("dir"):
            continue
        name = str(item.get("name") or Path(str(item["dir"])).name).strip()
        directory = str(item["dir"]).replace("\\", "/").strip("/")
        cleaned.append({
            **item,
            "id": str(item.get("id") or directory),
            "name": name,
            "dir": directory,
            "wrong_book": str(item.get("wrong_book") or f"{directory}/错题本.md").replace("\\", "/"),
            "mindmap_dirs": [str(x).replace("\\", "/").strip("/") for x in (item.get("mindmap_dirs") or [f"{directory}/思维导图"])],
        })
    out["subjects"] = cleaned or DEFAULT["subjects"]
    notes = data.get("note_subjects")
    out["note_subjects"] = [str(x) for x in notes] if isinstance(notes, list) and notes else DEFAULT["note_subjects"]
    return out


def legacy() -> dict:
    """旧版控制工作台没有配置文件时的兜底。"""
    subjects = []
    if (ROOT / "01-自动控制原理").is_dir():
        subjects.append({
            "id": "auto",
            "name": "自动控制原理",
            "dir": "01-自动控制原理",
            "wrong_book": "01-自动控制原理/错题本.md",
            "mindmap_dirs": ["01-自动控制原理/思维导图"],
            "question_bank": "05-工具/题库.md",
            "calc_bank": "05-工具/计算题.md",
        })
    if (ROOT / "03-测控基础").is_dir():
        subjects.append({
            "id": "measure",
            "name": "测控基础",
            "dir": "03-测控基础",
            "wrong_book": "03-测控基础/错题本.md",
            "mindmap_dirs": ["03-测控基础"],
        })
    return _normalize({**DEFAULT, "major": "控制科学与工程（旧版兼容）", "subjects": subjects or DEFAULT["subjects"]})


def load() -> dict:
    data = _read(CFG)
    if data:
        return _normalize(data)
    return legacy()


def primary_subject(cfg: dict | None = None) -> dict:
    cfg = cfg or load()
    return cfg["subjects"][0]


def subject_names(cfg: dict | None = None) -> list[str]:
    return [s["name"] for s in (cfg or load())["subjects"]]


def subject_by_dir(rel: str, cfg: dict | None = None) -> dict | None:
    rel = str(rel or "").replace("\\", "/").strip("/")
    for subject in (cfg or load())["subjects"]:
        directory = subject["dir"]
        if rel == directory or rel.startswith(directory + "/"):
            return subject
    return None


def wrong_book(cfg: dict | None = None) -> Path:
    """主错题本绝对路径；允许环境变量覆盖，便于宿主或测试。"""
    env = os.environ.get("STUDY_WORKBENCH_WRONG_BOOK") or os.environ.get("CONTROL_WORKBENCH_WRONG_BOOK")
    if env:
        return Path(env)
    return ROOT / primary_subject(cfg)["wrong_book"]


def ensure_default_file() -> Path:
    """首次运行时写入默认配置；已存在则不动。"""
    if not CFG.exists():
        CFG.write_text(json.dumps(DEFAULT, ensure_ascii=False, indent=2), encoding="utf-8")
    return CFG


if __name__ == "__main__":
    cfg = load()
    print(json.dumps({
        "name": cfg["name"],
        "major": cfg["major"],
        "exam": cfg["exam"],
        "subjects": cfg["subjects"],
        "note_subjects": cfg["note_subjects"],
        "config": str(CFG),
    }, ensure_ascii=False, indent=2))
