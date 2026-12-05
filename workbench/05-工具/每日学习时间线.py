#!/usr/bin/env python3
# 每日学习与进度生成器
# 读取 05-工具\笔记汇总.json、看板数据.json、打卡记录.csv，
# 把每天的笔记和进度汇总成一个可离线打开的单文件 HTML。
# 用法：python 05-工具\每日学习时间线.py
# 新增/修改笔记后，先跑 笔记.py build，再跑本脚本；本脚本也会尽量自动重建索引。

from __future__ import annotations

import datetime as _dt
import csv
import html
import json
import subprocess
import sys
from pathlib import Path
from urllib.parse import quote

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
INDEX = HERE / "笔记汇总.json"
DASHBOARD = HERE / "看板数据.json"
CHECKIN = HERE / "打卡记录.csv"
OUT = HERE / "每日学习与进度.html"


def rebuild_index() -> None:
    """尽量用现有的笔记索引脚本刷新一次；失败不阻塞生成。"""
    script = HERE / "笔记.py"
    if not script.exists():
        return
    try:
        subprocess.run(
            [sys.executable, str(script), "build", "--quiet"],
            cwd=str(HERE),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=False,
        )
    except Exception:
        pass


def strip_frontmatter(text: str) -> str:
    if text.startswith("---"):
        parts = text.split("---", 2)
        if len(parts) == 3:
            return parts[2].lstrip("\n")
    return text


def read_note(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""


def read_dashboard() -> dict:
    """读取看板聚合，用来展示阶段、打卡、复习、错题等进度。"""
    if not DASHBOARD.exists():
        return {}
    try:
        data = json.loads(DASHBOARD.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def read_checkins() -> dict[str, dict]:
    """读取打卡记录.csv，按日期汇总分钟、任务和科目。

    没有这个文件（还没开始打卡）时返回空字典，页面仍能正常显示笔记时间线。
    """
    if not CHECKIN.exists():
        return {}

    days: dict[str, dict] = {}
    try:
        with CHECKIN.open("r", encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                date = str(row.get("date", "")).strip()[:10]
                if len(date) != 10:
                    continue
                day = days.setdefault(
                    date,
                    {"minutes": 0, "tasks": 0, "subjects": [], "rest": False},
                )
                kind = str(row.get("kind", "study")).strip().lower()
                subject = str(row.get("subject", "")).strip()
                if kind == "rest":
                    day["rest"] = True
                    continue
                try:
                    day["minutes"] += int(float(row.get("minutes") or 0))
                except (TypeError, ValueError):
                    pass
                try:
                    day["tasks"] += int(float(row.get("tasks") or 0))
                except (TypeError, ValueError):
                    pass
                if subject and subject not in day["subjects"]:
                    day["subjects"].append(subject)
    except Exception:
        return {}
    return days


def build_payload() -> dict:
    if not INDEX.exists():
        rebuild_index()
    if not INDEX.exists():
        raise SystemExit(f"找不到笔记索引：{INDEX}")

    raw = json.loads(INDEX.read_text(encoding="utf-8"))
    notes: list[dict] = []

    for item in raw.get("notes", []):
        rel = str(item.get("path", "")).replace("/", "\\")
        abs_path = ROOT / rel
        content = strip_frontmatter(read_note(abs_path))
        updated = str(item.get("updated", "")).strip()
        date = updated[:10] if len(updated) >= 10 else "未标注"

        notes.append(
            {
                "id": str(item.get("id", rel)),
                "title": str(item.get("title", Path(rel).stem)),
                "subject": str(item.get("subject", "未分类")),
                "type": str(item.get("type", "笔记")),
                "date": date,
                "path": rel,
                "fileUrl": abs_path.as_uri() if abs_path.exists() else "",
                "excerpt": str(item.get("excerpt", "")),
                "words": int(item.get("words", 0) or 0),
                "headings": int(item.get("headings", 0) or 0),
                "tags": str(item.get("tags", "")),
                "content": content,
            }
        )

    notes.sort(key=lambda n: (n["date"], n["title"]), reverse=True)

    checkins = read_checkins()
    dashboard = read_dashboard()

    days: dict[str, dict] = {}
    for date, info in checkins.items():
        days[date] = {
            "minutes": int(info.get("minutes", 0) or 0),
            "tasks": int(info.get("tasks", 0) or 0),
            "subjects": list(info.get("subjects", [])),
            "rest": bool(info.get("rest", False)),
            "noteCount": 0,
            "words": 0,
        }

    for note in notes:
        date = note["date"]
        if date == "未标注":
            continue
        day = days.setdefault(
            date,
            {"minutes": 0, "tasks": 0, "subjects": [], "rest": False, "noteCount": 0, "words": 0},
        )
        day["noteCount"] += 1
        day["words"] += note["words"]

    note_dates = sorted({n["date"] for n in notes if n["date"] != "未标注"})
    all_dates = sorted(days)
    study_dates = sorted(d for d, info in days.items() if int(info.get("minutes", 0) or 0) > 0)
    total_words = sum(n["words"] for n in notes)
    subjects = sorted({n["subject"] for n in notes})
    types = sorted({n["type"] for n in notes})

    phase = dashboard.get("phase") if isinstance(dashboard.get("phase"), dict) else {}
    checkin = dashboard.get("checkin") if isinstance(dashboard.get("checkin"), dict) else {}
    review = dashboard.get("review") if isinstance(dashboard.get("review"), dict) else {}
    wrong = dashboard.get("wrong") if isinstance(dashboard.get("wrong"), dict) else {}
    exam = dashboard.get("exam") if isinstance(dashboard.get("exam"), dict) else {}
    subject_data = dashboard.get("subjects") if isinstance(dashboard.get("subjects"), dict) else {}

    progress = {
        "date": str(dashboard.get("date") or _dt.date.today().isoformat())[:10],
        "phase": {
            "id": str(phase.get("id", "")),
            "name": str(phase.get("name", "未配置")),
            "day": int(phase.get("day", 0) or 0),
            "total": int(phase.get("total", 0) or 0),
            "pct": int(phase.get("pct", 0) or 0),
            "next": phase.get("next") if isinstance(phase.get("next"), dict) else {},
        },
        "exam": {
            "date": str(exam.get("date", "")),
            "days": int(exam.get("days", 0) or 0),
        },
        "checkin": {
            "streak": int(checkin.get("streak", 0) or 0),
            "best": int(checkin.get("best", 0) or 0),
            "done_today": bool(checkin.get("done_today", False)),
            "today_minutes": int(checkin.get("today_minutes", 0) or 0),
            "goal": int(checkin.get("goal", 60) or 60),
            "days_total": int(checkin.get("days_total", 0) or 0),
            "hit30": int(checkin.get("hit30", 0) or 0),
        },
        "review": {
            "total": int(review.get("total", 0) or 0),
            "due": int(review.get("due", 0) or 0),
            "mastered": int(review.get("mastered", 0) or 0),
        },
        "wrong": {
            "total": int(wrong.get("total", 0) or 0),
            "due": int(wrong.get("due", 0) or 0),
            "passed": int(wrong.get("passed", 0) or 0),
        },
        "subjects": {
            "long": len(subject_data.get("long", []) or []),
            "sprint": len(subject_data.get("sprint", []) or []),
        },
        "warnings": [str(x) for x in (dashboard.get("warnings", []) or [])],
    }

    return {
        "generatedAt": _dt.datetime.now().astimezone().strftime("%Y-%m-%d %H:%M"),
        "stats": {
            "total": len(notes),
            "days": len(note_dates),
            "studyDays": len(study_dates),
            "timelineDays": len(all_dates),
            "subjects": len(subjects),
            "types": len(types),
            "words": total_words,
            "totalMinutes": sum(int(v.get("minutes", 0) or 0) for v in days.values()),
            "todayMinutes": progress["checkin"]["today_minutes"],
            "todayGoal": progress["checkin"]["goal"],
            "earliest": all_dates[0] if all_dates else "—",
            "latest": all_dates[-1] if all_dates else "—",
        },
        "progress": progress,
        "days": days,
        "notes": notes,
    }


HTML_TEMPLATE = r"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>每日学习与进度 · 学习工作台</title>
<style>
:root{
  --bg:#f4f0e7; --paper:#fffdf7; --ink:#202b30; --muted:#6f7a76; --line:#ded6c7;
  --accent:#2f6f5e; --accent-soft:#e2efe9; --accent-2:#b96b3f; --blue:#396a8f;
  --shadow:0 18px 50px rgba(50,60,55,.10); --radius:18px;
}
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{
  margin:0; color:var(--ink); background:
    radial-gradient(900px 500px at 8% 0%, rgba(47,111,94,.10), transparent 65%),
    radial-gradient(800px 500px at 95% 8%, rgba(185,107,63,.08), transparent 60%),
    var(--bg);
  font-family:"Noto Sans SC","Microsoft YaHei","PingFang SC","Hiragino Sans GB",sans-serif;
  line-height:1.7; -webkit-font-smoothing:antialiased;
}
button,input,select{font:inherit}
button{cursor:pointer}
.topbar{
  position:sticky; top:0; z-index:30; background:rgba(244,240,231,.88);
  border-bottom:1px solid rgba(222,214,199,.8); backdrop-filter:blur(16px);
}
.topbar-inner{max-width:1120px;margin:0 auto;padding:13px 24px;display:flex;align-items:center;justify-content:space-between;gap:20px}
.brand{display:flex;align-items:center;gap:11px}
.brand-mark{
  width:34px;height:34px;border-radius:10px;display:grid;place-items:center;
  background:var(--accent);color:#fff;font-weight:800;font-size:16px;letter-spacing:.03em;
  box-shadow:0 6px 16px rgba(47,111,94,.22)
}
.brand-text{display:flex;flex-direction:column;line-height:1.15}
.brand-title{font-weight:800;font-size:15px;letter-spacing:.02em}
.brand-sub{font-size:11px;color:var(--muted);letter-spacing:.12em}
.top-actions{display:flex;align-items:center;gap:14px}
.updated{font-size:12px;color:var(--muted)}
.ghost-link{
  color:var(--accent);text-decoration:none;font-size:13px;font-weight:700;
  border:1px solid rgba(47,111,94,.28);padding:6px 11px;border-radius:999px;background:rgba(255,253,247,.5)
}
.ghost-link:hover{background:var(--accent-soft)}
.wrap{max-width:1120px;margin:0 auto;padding:0 24px}
.hero{
  display:grid;grid-template-columns:minmax(0,1.35fr) minmax(280px,.65fr);
  gap:30px;align-items:end;padding:62px 0 28px
}
.eyebrow{font-size:11px;letter-spacing:.22em;color:var(--accent);font-weight:800;margin-bottom:14px}
h1{font-size:clamp(34px,5vw,58px);line-height:1.08;margin:0 0 18px;letter-spacing:-.03em;font-weight:850}
h1 em{font-style:normal;color:var(--accent)}
.lede{max-width:620px;color:#52615d;font-size:16px;margin:0}
.today-card{
  background:linear-gradient(155deg,#214b41,#2f6f5e 62%,#3a7c69);
  color:#fff;border-radius:24px;padding:24px 25px;box-shadow:0 20px 45px rgba(32,74,63,.22);
  position:relative;overflow:hidden
}
.today-card::after{
  content:"";position:absolute;width:190px;height:190px;border-radius:50%;
  right:-68px;top:-90px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.15)
}
.today-label{font-size:11px;letter-spacing:.2em;opacity:.75;margin-bottom:10px}
.today-date{font-size:28px;font-weight:800;line-height:1.1;margin-bottom:8px}
.today-text{font-size:14px;opacity:.9;margin:0}
.today-text strong{font-size:18px;font-weight:800}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:13px;margin:12px 0 28px}
.stat{
  background:rgba(255,253,247,.76);border:1px solid rgba(222,214,199,.85);
  border-radius:16px;padding:17px 18px;box-shadow:0 5px 18px rgba(60,70,65,.04)
}
.stat-label{display:block;font-size:12px;color:var(--muted);letter-spacing:.04em;margin-bottom:5px}
.stat-value{display:block;font-size:27px;font-weight:850;line-height:1.1;letter-spacing:-.02em}
.stat-value small{font-size:12px;font-weight:600;color:var(--muted);letter-spacing:0}
.progress-panel{
  display:grid;grid-template-columns:minmax(0,1.55fr) minmax(280px,.85fr);gap:16px;
  margin:0 0 22px;padding:18px;border:1px solid rgba(222,214,199,.9);border-radius:20px;
  background:rgba(255,253,247,.72);box-shadow:0 10px 30px rgba(50,60,55,.04)
}
.progress-kicker{font-size:11px;letter-spacing:.16em;color:var(--accent);font-weight:800;margin-bottom:4px}
.progress-title{font-size:20px;font-weight:850;letter-spacing:-.02em;line-height:1.25}
.progress-sub{color:var(--muted);font-size:12px;margin:3px 0 11px}
.progress-bar{height:8px;background:#e9e2d6;border-radius:999px;overflow:hidden}
.progress-bar span{display:block;height:100%;width:0;border-radius:inherit;background:linear-gradient(90deg,var(--accent),#6da58f);transition:width .5s ease}
.progress-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
.progress-cell{background:#fffdf8;border:1px solid rgba(222,214,199,.8);border-radius:13px;padding:10px 12px;min-width:0}
.progress-label{display:block;font-size:10px;color:var(--muted);letter-spacing:.06em;margin-bottom:2px}
.progress-cell strong{display:block;font-size:19px;line-height:1.2;letter-spacing:-.02em;white-space:nowrap}
.progress-cell strong small{font-size:10px;color:var(--muted);font-weight:600;letter-spacing:0}
.progress-note{grid-column:1/-1;color:var(--muted);font-size:11px;line-height:1.6;margin:-2px 0 0}
.filters{
  display:flex;flex-wrap:wrap;gap:10px;align-items:center;
  background:rgba(255,253,247,.72);border:1px solid var(--line);border-radius:16px;padding:13px;
  margin-bottom:34px;box-shadow:0 8px 24px rgba(50,60,55,.04)
}
.search-wrap{position:relative;flex:1;min-width:220px}
.search-wrap::before{content:"⌕";position:absolute;left:14px;top:50%;transform:translateY(-52%);color:var(--muted);font-size:19px}
#search{
  width:100%;border:1px solid #ded6c7;background:#fffdf8;border-radius:11px;
  padding:10px 13px 10px 37px;color:var(--ink);outline:none
}
#search:focus{border-color:rgba(47,111,94,.55);box-shadow:0 0 0 3px rgba(47,111,94,.10)}
select{
  border:1px solid #ded6c7;background:#fffdf8;border-radius:11px;padding:10px 31px 10px 12px;
  color:var(--ink);outline:none;max-width:160px
}
select:focus{border-color:rgba(47,111,94,.55)}
.reset{
  border:1px solid transparent;background:transparent;color:var(--muted);padding:9px 10px;border-radius:9px;font-size:13px
}
.reset:hover{background:var(--accent-soft);color:var(--accent)}
.filter-count{margin-left:auto;color:var(--muted);font-size:12px;white-space:nowrap}
.section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:20px}
.section-title{margin:0;font-size:25px;letter-spacing:-.02em}
.section-note{margin:0;color:var(--muted);font-size:12px}
.timeline{position:relative;padding:4px 0 18px}
.timeline::before{
  content:"";position:absolute;left:79px;top:8px;bottom:12px;width:1px;
  background:linear-gradient(var(--line),rgba(222,214,199,.15))
}
.day{position:relative;display:grid;grid-template-columns:92px minmax(0,1fr);gap:24px;padding:0 0 22px}
.day-marker{position:relative;text-align:right;padding-top:18px}
.day-dot{
  position:absolute;right:-4.5px;top:23px;width:9px;height:9px;border-radius:50%;
  background:var(--accent);box-shadow:0 0 0 5px var(--bg);border:1px solid #fff
}
.day-date{display:block;font-size:13px;font-weight:850;color:var(--accent);letter-spacing:.02em}
.day-weekday{display:block;font-size:11px;color:var(--muted);margin-top:1px}
.day-card{
  background:rgba(255,253,247,.82);border:1px solid rgba(222,214,199,.9);border-radius:var(--radius);
  box-shadow:0 8px 30px rgba(50,60,55,.05);overflow:hidden
}
.day-toggle{
  width:100%;display:flex;align-items:center;gap:12px;border:0;background:transparent;
  padding:17px 19px;text-align:left;color:var(--ink)
}
.day-toggle:hover{background:rgba(226,239,233,.45)}
.day-title{font-size:15px;font-weight:800}
.day-summary{color:var(--muted);font-size:12px;margin-left:auto;text-align:right}
.chev{
  width:24px;height:24px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;
  color:var(--muted);font-size:12px;transition:transform .18s ease;flex:0 0 auto
}
.day.open .chev{transform:rotate(90deg);background:var(--accent-soft);color:var(--accent);border-color:transparent}
.day-body{display:none;border-top:1px solid rgba(222,214,199,.72);padding:12px 12px 14px}
.day.open .day-body{display:block}
.day-progress{
  display:flex;flex-wrap:wrap;gap:12px;color:var(--muted);font-size:11px;
  padding:2px 4px 11px;border-bottom:1px dashed rgba(222,214,199,.8);margin-bottom:10px
}
.day-progress span::before{content:"·";margin-right:6px;color:var(--accent)}
.day-progress span:first-child::before{content:"";margin:0}
.day-empty{color:var(--muted);font-size:12px;padding:12px 10px;text-align:center;border:1px dashed var(--line);border-radius:10px}
.note-list{display:grid;gap:8px}
.note-card{
  width:100%;border:1px solid transparent;background:rgba(255,255,255,.55);border-radius:13px;
  padding:14px 15px;text-align:left;color:var(--ink);display:block;transition:.16s ease
}
.note-card:hover{border-color:rgba(47,111,94,.25);background:#fffdf8;transform:translateY(-1px);box-shadow:0 8px 22px rgba(50,60,55,.06)}
.note-top{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:7px}
.badge{
  display:inline-flex;align-items:center;border-radius:999px;padding:3px 8px;font-size:10px;
  font-weight:700;letter-spacing:.02em;line-height:1.4
}
.badge.subject{background:var(--accent-soft);color:#2c5d51}
.badge.type{background:#f3e9df;color:#8b5b39}
.badge.other{background:#e8eef4;color:#3f617d}
.note-title{display:block;font-size:14px;font-weight:800;letter-spacing:-.01em;margin-bottom:4px}
.note-excerpt{display:block;color:#62706c;font-size:12px;line-height:1.65;margin-bottom:8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.note-meta{display:flex;flex-wrap:wrap;gap:10px;color:#8b958f;font-size:11px}
.note-meta .more{color:var(--accent);font-weight:700}
.empty{
  text-align:center;color:var(--muted);border:1px dashed var(--line);border-radius:18px;
  padding:52px 20px;background:rgba(255,253,247,.55)
}
.empty strong{display:block;color:var(--ink);font-size:17px;margin-bottom:5px}
footer{padding:36px 0 48px;color:var(--muted);font-size:12px;text-align:center}
footer code{background:rgba(255,253,247,.7);border:1px solid var(--line);border-radius:6px;padding:2px 5px;color:#52615d}
.modal[hidden]{display:none}
.modal{
  position:fixed;inset:0;z-index:100;background:rgba(25,35,32,.46);backdrop-filter:blur(5px);
  display:grid;place-items:center;padding:24px
}
.modal-card{
  width:min(820px,100%);max-height:88vh;background:var(--paper);border-radius:22px;
  box-shadow:0 28px 80px rgba(15,25,20,.28);display:flex;flex-direction:column;overflow:hidden
}
.modal-head{display:flex;align-items:flex-start;gap:16px;padding:22px 24px 15px;border-bottom:1px solid var(--line)}
.modal-title-wrap{min-width:0;flex:1}
.modal-title{margin:0 0 7px;font-size:20px;line-height:1.35;letter-spacing:-.02em}
.modal-meta{display:flex;flex-wrap:wrap;gap:6px}
.modal-close{
  border:1px solid var(--line);background:#fffdf8;color:var(--muted);width:32px;height:32px;
  border-radius:50%;display:grid;place-items:center;font-size:18px;flex:0 0 auto
}
.modal-close:hover{color:var(--ink);border-color:#bfb5a5}
.modal-content{
  overflow:auto;padding:22px 26px;margin:0;white-space:normal;
  font-family:inherit;font-size:14px;line-height:1.85;color:#33413c
}
.modal-content h1,.modal-content h2,.modal-content h3,.modal-content h4{margin:1.1em 0 .45em;line-height:1.4;letter-spacing:-.01em}
.modal-content h1{font-size:23px}.modal-content h2{font-size:19px}.modal-content h3{font-size:16px}
.modal-content p{margin:.65em 0}
.modal-content ul{padding-left:1.4em;margin:.55em 0}
.modal-content li{margin:.22em 0}
.modal-content blockquote{margin:.8em 0;padding:8px 13px;border-left:3px solid var(--accent);background:var(--accent-soft);color:#425a52;border-radius:0 8px 8px 0}
.modal-content code{background:#f0ece2;border-radius:5px;padding:1px 5px;font-size:.92em}
.modal-content pre{background:#23332e;color:#eaf2ee;padding:13px 15px;border-radius:10px;overflow:auto;font-size:12px;line-height:1.65}
.modal-content pre code{background:transparent;color:inherit;padding:0}
.modal-content hr{border:0;border-top:1px solid var(--line);margin:1.2em 0}
.modal-foot{display:flex;align-items:center;gap:12px;padding:12px 24px 16px;border-top:1px solid var(--line);background:#fbf8f0}
.modal-path{font-size:11px;color:var(--muted);word-break:break-all;flex:1}
.file-link{color:var(--accent);text-decoration:none;font-size:12px;font-weight:800;white-space:nowrap}
.file-link:hover{text-decoration:underline}
body.modal-open{overflow:hidden}
@media(max-width:820px){
  .hero{grid-template-columns:1fr;padding-top:38px}
  .today-card{max-width:520px}
  .stats{grid-template-columns:repeat(2,1fr)}
  .progress-panel{grid-template-columns:1fr}
  .timeline::before{left:65px}
  .day{grid-template-columns:76px minmax(0,1fr);gap:15px}
  .day-marker{padding-top:15px}
  .day-dot{right:-3px;top:20px}
  .filter-count{margin-left:0;width:100%}
}
@media(max-width:520px){
  .wrap{padding:0 16px}
  .topbar-inner{padding:11px 16px}
  .updated{display:none}
  h1{font-size:38px}
  .stats{gap:9px}
  .stat{padding:13px}
  .stat-value{font-size:23px}
  .timeline::before{left:52px}
  .day{grid-template-columns:61px minmax(0,1fr);gap:11px}
  .day-date{font-size:12px}
  .day-summary{display:none}
  .day-toggle{padding:14px}
  .modal{padding:10px}
  .modal-card{max-height:92vh;border-radius:16px}
  .modal-head,.modal-content,.modal-foot{padding-left:16px;padding-right:16px}
}
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-inner">
    <div class="brand">
      <div class="brand-mark">学</div>
      <div class="brand-text"><span class="brand-title">学习工作台</span><span class="brand-sub">DAILY TIMELINE</span></div>
    </div>
    <div class="top-actions">
      <span class="updated">更新于 __GENERATED_AT__</span>
      <a class="ghost-link" href="#timeline">看时间线</a>
    </div>
  </div>
</header>

<main class="wrap">
  <section class="hero">
    <div>
      <div class="eyebrow">DAILY LEARNING · PROGRESS</div>
      <h1>每天学了什么，<br><em>一眼看到。</em></h1>
      <p class="lede">按笔记最后更新日期汇总科目与具体内容；学习分钟、复习和错题进度从台账带入。点开任意一条，查看全文；新增笔记或打卡后重新生成，就会出现在时间线上。</p>
    </div>
    <aside class="today-card">
      <div class="today-label">TODAY / 今日学习</div>
      <div class="today-date" id="todayDate">今天</div>
      <p class="today-text" id="todayText">正在读取记录…</p>
    </aside>
  </section>

  <section class="stats" aria-label="项目统计">
    <div class="stat"><span class="stat-label">笔记总数</span><span class="stat-value" id="statTotal">—</span></div>
    <div class="stat"><span class="stat-label">有笔记的日期</span><span class="stat-value" id="statDays">—</span></div>
    <div class="stat"><span class="stat-label">覆盖科目</span><span class="stat-value" id="statSubjects">—</span></div>
    <div class="stat"><span class="stat-label">累计字数</span><span class="stat-value" id="statWords">—</span></div>
  </section>

  <section class="progress-panel" aria-label="学习进度">
    <div>
      <div class="progress-kicker">PROGRESS / 当前阶段</div>
      <div class="progress-title" id="phaseTitle">正在读取进度…</div>
      <div class="progress-sub" id="phaseSub">—</div>
      <div class="progress-bar" aria-hidden="true"><span id="phaseBar"></span></div>
    </div>
    <div class="progress-grid">
      <div class="progress-cell"><span class="progress-label">今日学习</span><strong id="todayStudy">—</strong></div>
      <div class="progress-cell"><span class="progress-label">连续打卡</span><strong id="statStreak">—</strong></div>
      <div class="progress-cell"><span class="progress-label">到期复习</span><strong id="dueReview">—</strong></div>
      <div class="progress-cell"><span class="progress-label">到期错题</span><strong id="dueWrong">—</strong></div>
      <span class="progress-note" id="progressNote"></span>
    </div>
  </section>

  <section class="filters" aria-label="筛选">
    <div class="search-wrap"><input id="search" type="search" placeholder="搜标题、摘要或正文…" autocomplete="off"></div>
    <select id="subjectFilter" aria-label="科目筛选"></select>
    <select id="typeFilter" aria-label="类型筛选"></select>
    <button class="reset" id="resetBtn" type="button">清空筛选</button>
    <span class="filter-count" id="filterCount"></span>
  </section>

  <section id="timeline">
    <div class="section-head">
      <h2 class="section-title">学习时间线</h2>
      <p class="section-note" id="periodNote"></p>
    </div>
    <div class="timeline" id="timelineList"></div>
  </section>
</main>

<div class="modal" id="modal" hidden>
  <article class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <header class="modal-head">
      <div class="modal-title-wrap">
        <h3 class="modal-title" id="modalTitle"></h3>
        <div class="modal-meta" id="modalMeta"></div>
      </div>
      <button class="modal-close" id="modalClose" type="button" aria-label="关闭">×</button>
    </header>
    <div class="modal-content" id="modalContent"></div>
    <footer class="modal-foot">
      <span class="modal-path" id="modalPath"></span>
      <a class="file-link" id="fileLink" href="#" target="_blank" rel="noopener">打开原文件 →</a>
    </footer>
  </article>
</div>

<footer>
  笔记来自 <code>05-工具\笔记汇总.json</code>，学习分钟来自 <code>打卡记录.csv</code>，阶段/复习/错题来自 <code>看板数据.json</code>。新增笔记或打卡后运行：
  <code>python 05-工具\笔记.py build</code> → <code>python 05-工具\每日学习时间线.py</code>
</footer>

<script>
const DATA = __DATA__;

const state = {
  query: "",
  subject: "全部",
  type: "全部",
  open: new Set(DATA.stats.latest && DATA.stats.latest !== "—" ? [DATA.stats.latest] : [])
};

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
const escAttr = (s) => esc(s);

function todayISO(){
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`;
}
function fmtDate(iso){
  if (!iso || iso === "未标注") return "未标注日期";
  const [y,m,d] = iso.split("-").map(Number);
  return `${m}月${d}日`;
}
function weekday(iso){
  if (!iso || iso === "未标注") return "";
  const d = new Date(`${iso}T00:00:00`);
  return ["星期日","星期一","星期二","星期三","星期四","星期五","星期六"][d.getDay()] || "";
}
function fmtNum(n){ return Number(n || 0).toLocaleString("zh-CN"); }

function inline(s){
  return esc(s)
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}
function mdToHtml(src){
  if (!src) return "<p>（暂无正文）</p>";
  const lines = src.split(/\r?\n/);
  const out = [];
  let list = false, code = false;
  const closeList = () => { if (list) { out.push("</ul>"); list = false; } };
  const flush = () => {};
  for (const raw of lines) {
    const line = raw.replace(/\s+$/, "");
    if (/^```/.test(line)) {
      closeList();
      out.push(code ? "</code></pre>" : "<pre><code>");
      code = !code;
      continue;
    }
    if (code) { out.push(esc(raw)); continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) {
      closeList();
      const level = Math.min(h[1].length + 1, 6);
      out.push(`<h${level}>${inline(h[2])}</h${level}>`);
      continue;
    }
    if (!line.trim()) { closeList(); continue; }
    if (/^---+$/.test(line)) { closeList(); out.push("<hr>"); continue; }
    const li = line.match(/^[-*]\s+(.*)$/);
    if (li) {
      if (!list) { out.push("<ul>"); list = true; }
      out.push(`<li>${inline(li[1])}</li>`);
      continue;
    }
    const bq = line.match(/^>\s?(.*)$/);
    if (bq) { closeList(); out.push(`<blockquote>${inline(bq[1])}</blockquote>`); continue; }
    closeList();
    out.push(`<p>${inline(line)}</p>`);
  }
  closeList();
  if (code) out.push("</code></pre>");
  return out.join("");
}

function filteredNotes(){
  const q = state.query.trim().toLowerCase();
  return DATA.notes.filter((n) => {
    if (state.subject !== "全部" && n.subject !== state.subject) return false;
    if (state.type !== "全部" && n.type !== state.type) return false;
    if (!q) return true;
    return [n.title, n.excerpt, n.content, n.tags, n.subject, n.type].join(" ").toLowerCase().includes(q);
  });
}

function groupByDate(notes, includeEmpty){
  const map = new Map();
  for (const n of notes) {
    if (!map.has(n.date)) map.set(n.date, []);
    map.get(n.date).push(n);
  }
  if (includeEmpty) {
    for (const date of Object.keys(DATA.days || {})) {
      if (!map.has(date)) map.set(date, []);
    }
  }
  return [...map.entries()].sort((a,b) => (a[0] < b[0] ? 1 : -1));
}

function dayInfo(date){
  return (DATA.days && DATA.days[date]) || {minutes:0,tasks:0,subjects:[],rest:false,noteCount:0,words:0};
}

function renderStats(){
  const s = DATA.stats;
  $("#statTotal").textContent = fmtNum(s.total);
  $("#statDays").textContent = fmtNum(s.days);
  $("#statSubjects").textContent = fmtNum(s.subjects);
  $("#statWords").innerHTML = `${fmtNum(s.words)}<small> 字</small>`;

  const p = DATA.progress || {};
  const phase = p.phase || {};
  const checkin = p.checkin || {};
  const review = p.review || {};
  const wrong = p.wrong || {};
  const exam = p.exam || {};

  $("#phaseTitle").textContent = phase.id ? `${phase.id} · ${phase.name}` : "尚未配置阶段";
  const next = phase.next && phase.next.in_days != null
    ? ` · 下一阶段 ${phase.next.name || ""} ${fmtNum(phase.next.in_days)} 天后`
    : "";
  $("#phaseSub").textContent = phase.total
    ? `第 ${fmtNum(phase.day)} / ${fmtNum(phase.total)} 天 · ${fmtNum(phase.pct)}%${next}`
    : "还没有阶段数据";
  $("#phaseBar").style.width = `${Math.max(0, Math.min(100, Number(phase.pct || 0)))}%`;

  $("#todayStudy").innerHTML = `${fmtNum(checkin.today_minutes)}<small> / ${fmtNum(checkin.goal || 60)} 分钟</small>`;
  $("#statStreak").innerHTML = `${fmtNum(checkin.streak)}<small> 天</small>`;
  $("#dueReview").innerHTML = `${fmtNum(review.due)}<small> 项</small>`;
  $("#dueWrong").innerHTML = `${fmtNum(wrong.due)}<small> 道</small>`;

  const warnings = (p.warnings || []).filter(Boolean);
  $("#progressNote").textContent = warnings.length
    ? `${warnings[0]}；进度卡显示的是当前汇总，时间线仍按笔记日期显示。`
    : `距考试 ${fmtNum(exam.days)} 天 · 已有 ${fmtNum(checkin.days_total)} 个打卡学习日 · 复习 ${fmtNum(review.total)} 项 / 错题 ${fmtNum(wrong.total)} 道`;
  $("#periodNote").textContent = s.earliest && s.earliest !== "—"
    ? `记录范围：${s.earliest} → ${s.latest} · 笔记 ${fmtNum(s.total)} 篇 · 打卡 ${fmtNum(s.studyDays)} 天`
    : "尚未形成时间线";

  const today = p.date || todayISO();
  const t = DATA.notes.filter(n => n.date === today);
  const d = dayInfo(today);
  const bits = [];
  if (t.length) bits.push(`今天记录了 <strong>${t.length}</strong> 篇笔记`);
  if (d.minutes) bits.push(`学习 <strong>${fmtNum(d.minutes)}</strong> 分钟`);
  if (!bits.length) bits.push("今天还没有记录；学完一点，就在 06-笔记 里留一条。");
  $("#todayDate").textContent = fmtDate(today);
  $("#todayText").innerHTML = bits.join(" · ");
}

function fillFilters(){
  const subjects = [...new Set(DATA.notes.map(n => n.subject))].sort();
  const types = [...new Set(DATA.notes.map(n => n.type))].sort();
  $("#subjectFilter").innerHTML = `<option value="全部">全部科目</option>` + subjects.map(s => `<option value="${escAttr(s)}">${esc(s)}</option>`).join("");
  $("#typeFilter").innerHTML = `<option value="全部">全部类型</option>` + types.map(t => `<option value="${escAttr(t)}">${esc(t)}</option>`).join("");
}

function render(){
  const notes = filteredNotes();
  const filtering = Boolean(state.query.trim() || state.subject !== "全部" || state.type !== "全部");
  const groups = groupByDate(notes, !filtering);
  $("#filterCount").textContent = `显示 ${notes.length} / ${DATA.notes.length} 篇`;
  $("#timelineList").innerHTML = groups.length ? groups.map(([date, items]) => {
    const open = filtering || state.open.has(date);
    const d = dayInfo(date);
    const subjects = [...new Set(items.map(n => n.subject))];
    const wordCount = items.reduce((sum, n) => sum + Number(n.words || 0), 0);
    const summary = [];
    if (items.length) {
      summary.push(`${items.length} 篇`, `${fmtNum(wordCount)} 字`);
    } else {
      summary.push("没有笔记");
    }
    if (d.minutes) summary.push(`${fmtNum(d.minutes)} 分钟`);
    if (d.rest && !d.minutes) summary.push("休息日");
    return `
      <section class="day ${open ? "open" : ""}" data-date="${escAttr(date)}">
        <div class="day-marker">
          <span class="day-dot"></span>
          <span class="day-date">${esc(fmtDate(date))}</span>
          <span class="day-weekday">${esc(weekday(date))}</span>
        </div>
        <div class="day-card">
          <button class="day-toggle" type="button" data-date="${escAttr(date)}" aria-expanded="${open}">
            <span class="day-title">${esc(fmtDate(date))} · ${esc(weekday(date))}</span>
            <span class="day-summary">${summary.join(" · ")}${subjects.length ? ` · ${esc(subjects.join("、"))}` : ""}</span>
            <span class="chev">›</span>
          </button>
          <div class="day-body">
            <div class="day-progress">
              <span>学习 ${fmtNum(d.minutes)} 分钟</span>
              <span>任务 ${fmtNum(d.tasks)} 项</span>
              <span>${d.rest ? "休息日" : "学习日"}</span>
            </div>
            <div class="note-list">
              ${items.length ? items.map(n => `
                <button class="note-card" type="button" data-id="${escAttr(n.id)}">
                  <span class="note-top"><span class="badge subject">${esc(n.subject)}</span><span class="badge type">${esc(n.type)}</span></span>
                  <span class="note-title">${esc(n.title)}</span>
                  <span class="note-excerpt">${esc(n.excerpt || "（暂无摘要）")}</span>
                  <span class="note-meta"><span>${fmtNum(n.words)} 字</span><span>${fmtNum(n.headings)} 个标题</span><span class="more">查看全文 →</span></span>
                </button>
              `).join("") : `<div class="day-empty">当天没有笔记记录。</div>`}
            </div>
          </div>
        </div>
      </section>`;
  }).join("") : `<div class="empty"><strong>没有匹配的笔记</strong>换个关键词，或清空筛选看看。</div>`;
}

function openNote(id){
  const n = DATA.notes.find(x => x.id === id);
  if (!n) return;
  $("#modalTitle").textContent = n.title;
  $("#modalMeta").innerHTML = `<span class="badge subject">${esc(n.subject)}</span><span class="badge type">${esc(n.type)}</span><span class="badge other">${esc(fmtDate(n.date))}</span>`;
  $("#modalContent").innerHTML = mdToHtml(n.content);
  $("#modalPath").textContent = n.path;
  const link = $("#fileLink");
  if (n.fileUrl) { link.href = n.fileUrl; link.style.display = ""; } else { link.style.display = "none"; }
  $("#modal").hidden = false;
  document.body.classList.add("modal-open");
  $("#modalClose").focus();
}
function closeNote(){
  $("#modal").hidden = true;
  document.body.classList.remove("modal-open");
  $("#fileLink").style.display = "";
}

function init(){
  renderStats();
  fillFilters();
  render();

  $("#search").addEventListener("input", (e) => { state.query = e.target.value; render(); });
  $("#subjectFilter").addEventListener("change", (e) => { state.subject = e.target.value; render(); });
  $("#typeFilter").addEventListener("change", (e) => { state.type = e.target.value; render(); });
  $("#resetBtn").addEventListener("click", () => {
    state.query = ""; state.subject = "全部"; state.type = "全部";
    $("#search").value = ""; $("#subjectFilter").value = "全部"; $("#typeFilter").value = "全部";
    render();
  });

  $("#timelineList").addEventListener("click", (e) => {
    const toggle = e.target.closest(".day-toggle");
    if (toggle) {
      const date = toggle.dataset.date;
      if (state.open.has(date)) state.open.delete(date); else state.open.add(date);
      render();
      return;
    }
    const card = e.target.closest(".note-card");
    if (card) openNote(card.dataset.id);
  });
  $("#modalClose").addEventListener("click", closeNote);
  $("#modal").addEventListener("click", (e) => { if (e.target === $("#modal")) closeNote(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#modal").hidden) closeNote(); });
}
document.addEventListener("DOMContentLoaded", init);
</script>
</body>
</html>
"""


def main() -> None:
    rebuild_index()
    payload = build_payload()
    data_json = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html_text = (
        HTML_TEMPLATE
        .replace("__GENERATED_AT__", html.escape(payload["generatedAt"]))
        .replace("__DATA__", data_json)
    )
    OUT.write_text(html_text, encoding="utf-8")
    print(f"OK  {OUT}")
    print(f"    {payload['stats']['total']} 篇 / {payload['stats']['days']} 个笔记日期 / {payload['stats']['subjects']} 个科目 / 打卡 {payload['stats']['studyDays']} 天")


if __name__ == "__main__":
    main()
