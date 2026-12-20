"""笔记汇总与分类：扫描工作台里的 Markdown，生成一份可筛选的笔记索引。

数据源：
  - 已有学习文档：00-规划 / 04-科研 / 99-每周复盘.md
  - 科目目录：由 工作台配置.json 的 subjects 决定（默认 01-专业课、03-基础课）
  - 新笔记：06-笔记/**/*.md（带 frontmatter：title / subject / type / tags）
  - 各科目错题本是独立台账，不进入笔记索引（面板「打开错题本」直接读）

用法：
  python 笔记.py build                         # 生成 笔记汇总.json
  python 笔记.py list                          # 按科目/类型看全部笔记
  python 笔记.py list --subject 专业课 --type 章节精华
  python 笔记.py stats                         # 科目/类型/标签计数
  python 笔记.py add --title "一个概念怎么用" --subject 专业课 --type 随手笔记 --tags "概念,易错" --content "..."
  python 笔记.py add --json note.json          # 面板/宿主用：从 JSON 读 title/subject/type/tags/content
  python 笔记.py delete --id "06-笔记/2026-xx.md"  # 只删除 06-笔记 内的自定义 Markdown 笔记
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from datetime import date, datetime
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
NOTES_DIR = ROOT / "06-笔记"
OUT = HERE / "笔记汇总.json"
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
import 工作台配置 as wbcfg  # noqa: E402

_CFG = wbcfg.load()
# 扫描哪些目录；值是默认科目。06-笔记 单独处理，frontmatter 里的 subject 优先。
ROOTS = [("00-规划", "规划"), ("04-科研", "科研")]
ROOTS += [(s["dir"], s["name"]) for s in _CFG["subjects"]]
EXTRA_FILES = [ROOT / "99-每周复盘.md"]
# 错题本是独立台账：仍由 错题重做.py / 看板数据.py / 面板「打开错题本」读取，但不进入笔记索引。
NON_NOTE_FILES = {(ROOT / s["wrong_book"]).resolve() for s in _CFG["subjects"]}

DEFAULT_SUBJECT = "未分类"
DEFAULT_TYPE = "随手笔记"
TYPE_RULES = [
    ("思维导图", "思维导图"),
    ("章节精华", "章节精华"),
    ("难点详解", "难点详解"),
    ("知识地图", "知识地图"),
    ("错题", "错题"),
    ("实验", "实验记录"),
    ("阅读", "阅读"),
    ("规划", "规划"),
    ("路线", "规划"),
    ("院校", "规划"),
    ("复盘", "复盘"),
    ("笔记", "随手笔记"),
]


def split_frontmatter(text: str) -> tuple[dict, str]:
    """只解析简单的 key: value frontmatter，不引入 PyYAML。"""
    if not text.startswith("---"):
        return {}, text
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}, text
    end = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end = i
            break
    if end is None:
        return {}, text
    meta: dict = {}
    for line in lines[1:end]:
        if ":" not in line:
            continue
        key, value = line.split(":", 1)
        key = key.strip().lower()
        value = value.strip().strip('"\'')
        if not key:
            continue
        if key == "tags":
            value = value.strip("[]")
            meta[key] = [x.strip().strip('"\'') for x in re.split(r"[,，、]", value) if x.strip()]
        else:
            meta[key] = value
    return meta, "\n".join(lines[end + 1:])


def clean_excerpt(body: str, limit: int = 120) -> str:
    for line in body.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or s.startswith(">") or s.startswith("```") or s.startswith("|"):
            continue
        s = re.sub(r"^[-*+]\s+", "", s)
        s = re.sub(r"[*_`]", "", s)
        if s:
            return s[:limit] + ("…" if len(s) > limit else "")
    return ""


def heading_tags(body: str, limit: int = 5) -> list[str]:
    tags = []
    for line in body.splitlines():
        if not line.startswith("## "):
            continue
        tag = re.sub(r"^\d+[\.、\s]*", "", line[3:].strip())
        tag = re.sub(r"\s+", " ", tag)
        if tag and len(tag) <= 24 and tag not in tags:
            tags.append(tag)
        if len(tags) >= limit:
            break
    return tags


def subject_of(path: Path, meta: dict) -> str:
    if meta.get("subject"):
        return str(meta["subject"]).strip() or DEFAULT_SUBJECT
    if path.name.startswith("99-"):
        return "复盘"
    try:
        top = path.relative_to(ROOT).parts[0]
    except ValueError:
        return DEFAULT_SUBJECT
    for folder, subject in ROOTS:
        if top == folder:
            return subject
    if top == "06-笔记":
        return DEFAULT_SUBJECT
    return DEFAULT_SUBJECT


def type_of(path: Path, meta: dict) -> str:
    if meta.get("type"):
        return str(meta["type"]).strip() or DEFAULT_TYPE
    for keyword, typ in TYPE_RULES:
        if keyword in path.name:
            return typ
    if "思维导图" in path.parts:
        return "思维导图"
    return DEFAULT_TYPE


def title_of(path: Path, body: str, meta: dict) -> str:
    if meta.get("title"):
        return str(meta["title"]).strip()
    for line in body.splitlines():
        if line.startswith("# "):
            return line[2:].strip()
    return path.stem


def parse_note(path: Path) -> dict:
    text = path.read_text(encoding="utf-8", errors="replace")
    meta, body = split_frontmatter(text)
    tags = meta.get("tags") or []
    if isinstance(tags, str):
        tags = [x.strip() for x in re.split(r"[,，、]", tags) if x.strip()]
    # 已有文档没有 frontmatter tags；只给章节精华/难点详解自动补章节标签，避免把普通标题都当标签。
    if not tags and path.name in {"章节精华.md", "难点详解.md"}:
        tags = heading_tags(body)
    title = title_of(path, body, meta)
    rel = path.relative_to(ROOT)
    mtime = datetime.fromtimestamp(path.stat().st_mtime).date().isoformat()
    return {
        "id": rel.as_posix(),
        "title": title,
        "subject": subject_of(path, meta),
        "type": type_of(path, meta),
        "tags": tags[:8],
        "path": str(rel),
        "updated": mtime,
        "words": len(re.findall(r"[\u4e00-\u9fff]", body)) + len(re.findall(r"[A-Za-z0-9]+", body)),
        "headings": len(re.findall(r"^##+ ", body, flags=re.MULTILINE)),
        "excerpt": clean_excerpt(body),
        "frontmatter": bool(meta),
        "source": "06-笔记" if rel.parts and rel.parts[0] == "06-笔记" else "工作台",
    }


def note_files() -> list[Path]:
    files: list[Path] = []
    for folder, _ in ROOTS:
        base = ROOT / folder
        if not base.exists():
            continue
        for p in sorted(base.rglob("*.md")):
            if p.name.lower() in {"readme.md", "readme.markdown"}:
                continue
            if p.resolve() in NON_NOTE_FILES:
                continue
            files.append(p)
    for p in EXTRA_FILES:
        if p.exists():
            files.append(p)
    if NOTES_DIR.exists():
        for p in sorted(NOTES_DIR.rglob("*.md")):
            if p.name.lower() in {"readme.md", "readme.markdown"}:
                continue
            files.append(p)
    # 去重（防止 06-笔记 被重复放进 ROOTS 时出现两次）
    seen = set()
    unique = []
    for p in files:
        key = str(p.resolve()).lower()
        if key not in seen:
            seen.add(key)
            unique.append(p)
    return unique


def counters(items: list[dict], key: str) -> list[dict]:
    counts: dict[str, int] = {}
    for item in items:
        name = str(item.get(key) or "").strip()
        if name:
            counts[name] = counts.get(name, 0) + 1
    return [{"name": k, "count": v} for k, v in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))]


def build() -> dict:
    notes = []
    for p in note_files():
        try:
            notes.append(parse_note(p))
        except OSError:
            continue
    notes.sort(key=lambda n: (n.get("updated") or "", n.get("title") or ""), reverse=True)
    tag_counts: dict[str, int] = {}
    for n in notes:
        for tag in n.get("tags") or []:
            tag_counts[tag] = tag_counts.get(tag, 0) + 1
    return {
        "ok": True,
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "root": str(ROOT),
        "notes_dir": str(NOTES_DIR),
        "total": len(notes),
        "subjects": counters(notes, "subject"),
        "types": counters(notes, "type"),
        "tags": [{"name": k, "count": v} for k, v in sorted(tag_counts.items(), key=lambda kv: (-kv[1], kv[0]))],
        "notes": notes,
    }


def write_json(data: dict, out: Path = OUT) -> None:
    out.parent.mkdir(parents=True, exist_ok=True)
    tmp = out.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(out)


def cmd_build(args) -> None:
    data = build()
    write_json(data, Path(args.out) if args.out else OUT)
    if not args.quiet:
        print(f"✓ 笔记汇总：{data['total']} 篇，{len(data['subjects'])} 个科目，{len(data['types'])} 种类型")


def filtered_notes(args) -> list[dict]:
    notes = build()["notes"]
    if args.subject:
        notes = [n for n in notes if n["subject"] == args.subject]
    if args.type:
        notes = [n for n in notes if n["type"] == args.type]
    if args.tag:
        notes = [n for n in notes if args.tag in (n.get("tags") or [])]
    if args.search:
        needle = args.search.lower()
        notes = [n for n in notes if needle in (n["title"] + " " + n["excerpt"] + " " + " ".join(n.get("tags") or [])).lower()]
    return notes


def cmd_list(args) -> None:
    notes = filtered_notes(args)
    if not notes:
        print("没有匹配的笔记。")
        return
    print(f"{'标题':<28} {'科目':<12} {'类型':<10} {'更新':<12} 标签")
    for n in notes:
        print(f"{n['title'][:26]:<28} {n['subject'][:10]:<12} {n['type'][:8]:<10} {n['updated']:<12} {', '.join(n.get('tags') or [])}")


def cmd_stats(args) -> None:
    data = build()
    print(f"共 {data['total']} 篇笔记")
    print("按科目：")
    for x in data["subjects"]:
        print(f"  {x['name']}：{x['count']}")
    print("按类型：")
    for x in data["types"]:
        print(f"  {x['name']}：{x['count']}")
    print("标签（前 20）：")
    for x in data["tags"][:20]:
        print(f"  {x['name']}：{x['count']}")


def safe_slug(title: str) -> str:
    slug = re.sub(r'[\\/:*?"<>|\s]+', "-", title).strip("-.")
    slug = re.sub(r"-{2,}", "-", slug)
    return (slug or "note")[:60]


def cmd_add(args) -> None:
    if args.json:
        payload = json.loads(Path(args.json).read_text(encoding="utf-8"))
    else:
        payload = {
            "title": args.title,
            "subject": args.subject,
            "type": args.type,
            "tags": args.tags,
            "content": args.content,
        }
    if not isinstance(payload, dict):
        raise ValueError("笔记 JSON 必须是对象")
    title = str(payload.get("title") or "").strip()
    if not title:
        raise ValueError("标题不能为空")
    subject = str(payload.get("subject") or DEFAULT_SUBJECT).strip() or DEFAULT_SUBJECT
    typ = str(payload.get("type") or DEFAULT_TYPE).strip() or DEFAULT_TYPE
    raw_tags = payload.get("tags") or []
    if isinstance(raw_tags, str):
        tags = [x.strip() for x in re.split(r"[,，、]", raw_tags) if x.strip()]
    else:
        tags = [str(x).strip() for x in raw_tags if str(x).strip()]
    content = str(payload.get("content") or "").strip()
    NOTES_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{date.today().isoformat()}-{safe_slug(title)}.md"
    path = NOTES_DIR / filename
    n = 2
    while path.exists():
        path = NOTES_DIR / f"{date.today().isoformat()}-{safe_slug(title)}-{n}.md"
        n += 1
    lines = [
        "---",
        f"title: {title}",
        f"subject: {subject}",
        f"type: {typ}",
        f"tags: {', '.join(tags)}",
        f"created: {date.today().isoformat()}",
        "---",
        "",
        f"# {title}",
        "",
    ]
    if content:
        lines.append(content)
        lines.append("")
    path.write_text("\n".join(lines), encoding="utf-8")
    print(f"✓ 已添加笔记：{path.relative_to(ROOT)}")


def cmd_delete(args) -> None:
    """删除 06-笔记 下的自定义 Markdown 笔记；内置学习文档与 README 受保护。"""
    raw_id = str(args.id or "").strip().replace("\\", "/")
    if not raw_id:
        raise ValueError("缺少笔记 id")
    if raw_id.startswith("/") or ".." in raw_id.split("/") or "\x00" in raw_id:
        raise ValueError("笔记路径不合法")
    path = (ROOT / raw_id).resolve()
    notes_dir = NOTES_DIR.resolve()
    try:
        inside = path.parent == notes_dir or notes_dir in path.parents
    except ValueError:
        inside = False
    if not inside:
        raise ValueError("只能删除 06-笔记 里的自定义笔记；工作台内置学习文档受保护")
    if path.suffix.lower() != ".md":
        raise ValueError("只能删除 Markdown 笔记")
    if path.name.lower() in {"readme.md", "readme.markdown"}:
        raise ValueError("README.md 不能删除")
    known = {str(p.resolve()).lower() for p in note_files()}
    if str(path).lower() not in known:
        raise ValueError("这篇笔记不在笔记索引中，未删除")
    if not path.exists() or not path.is_file():
        raise ValueError("笔记不存在或已被删除")
    path.unlink()
    try:
        rel = path.relative_to(ROOT).as_posix()
    except ValueError:
        rel = raw_id
    print(f"✓ 已删除笔记：{rel}")


def main() -> None:
    ap = argparse.ArgumentParser(description="学习工作台 · 笔记汇总与分类")
    sub = ap.add_subparsers(dest="cmd")
    p_build = sub.add_parser("build")
    p_build.add_argument("--out")
    p_build.add_argument("--quiet", action="store_true")
    p_list = sub.add_parser("list")
    p_list.add_argument("--subject")
    p_list.add_argument("--type")
    p_list.add_argument("--tag")
    p_list.add_argument("--search")
    sub.add_parser("stats")
    p_add = sub.add_parser("add")
    p_add.add_argument("--json")
    p_add.add_argument("--title")
    p_add.add_argument("--subject")
    p_add.add_argument("--type")
    p_add.add_argument("--tags")
    p_add.add_argument("--content")
    p_delete = sub.add_parser("delete")
    p_delete.add_argument("--id", required=True)
    args = ap.parse_args()

    try:
        if args.cmd == "build":
            cmd_build(args)
        elif args.cmd == "list":
            cmd_list(args)
        elif args.cmd == "stats":
            cmd_stats(args)
        elif args.cmd == "add":
            cmd_add(args)
        elif args.cmd == "delete":
            cmd_delete(args)
        else:
            cmd_stats(args)
    except (ValueError, OSError, json.JSONDecodeError) as error:
        print(f"✗ {error}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()

