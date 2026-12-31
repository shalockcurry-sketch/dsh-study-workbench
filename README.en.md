> **v1.14.0 (2026-12-31)** — syncs local plugin v0.71.0: evidence layer and closeout. Every learning action becomes an immutable evidence event (append-only JSONL with corrected / retracted follow-ups); legacy modules dual-write and backfill what can be reconstructed; the five mastery levels, cockpit evidence cards, knowledge-point timeline and usage stats are all derived by replaying events and can be rebuilt in one click, while the mistake book becomes a derived view. Mastery gates and evidence thresholds block unsupported promotion and keep unconfirmed knowledge points out of statistics; whiteboard step 6 routes formula / procedure / memory items to server-side deterministic grading cards (expected answers stay server-side, no model round-trip, answers never enter the prompt) and concept / design items to structured "explain it back" grading with citation anchors and one-click overturn; a three-level hint ladder records `hint_level` and downgrades answers after viewing the full solution; skipped gates leave a trace without unlocking; unsourced AI content is labelled unverified and excluded from mastery evidence. Chat-skill reports flow back through `05-工具/证据报告/` (whole-file validation, idempotent re-import, conflict rejection), learner-profile claims carry evidence references and can be viewed, retracted (auto-downgraded to speculation), edited or forgotten, and lesson completion is confirmed or unconfirmed manually. Verified locally with `selfcheck --full` (55 checks), 56/56 evidence unit tests and 13/13 Edge sandbox E2E; real DSH desktop host and real model output still need manual verification. Also see the v1.13.0 notes below.

> **v1.13.0 (2026-12-22)** — syncs local plugin v0.70.0: 8-tab Study Toolbox (handwriting grading with manual transcription text instead of OCR, variant questions, mock exams from the real question bank, classroom capture, voice/text recitation without recording, graduate-exam tools, print / weekly report card canvas, local trash with restore), `study-ai` text channel (grade / variant / translate / coach, 503 when no model), in-hub practice with wrong-book preview, confirmation and undo, draggable first-order / second-order / PID simulations and AI lesson-prep scoring, expanded global search, 390px mobile mini mode, and video chapter quizzes / bilingual sentence translation / smart playback speed. Study records stay local and self-tests are not mastery. Also see the v1.12.0 notes below.

> **v1.12.0 (2026-12-22)** — syncs local plugin v0.69.0: Today Cockpit landing page with a single primary action, single-source metrics (goal source, exam type/name, empty-state reasons, evidence cards), three-tier study flow (fast / standard / deep) with 04:00 study-day boundary and carry-over, task-based top navigation (Today / Study / Review / Materials / Plan) plus a knowledge-point hub, tiered settings with storage panel, and checksum-verified learning backups with diff preview and undo. Also includes English learning, paper analysis, local subtitle generation, AI chapter summaries, complete chapter notes, multi-figure galleries, and Vibe preferences.

<p align="center">
  <img src="assets/banner.svg" alt="DSH Study Workbench" width="100%">
</p>

<h1 align="center">DSH Study Workbench</h1>
<p align="center"><strong>Generic core + replaceable major packs.</strong> A local-first DSH plugin, preset, and study workspace for any major.</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-5eead4.svg"></a>
  <img alt="DSH" src="https://img.shields.io/badge/DSH-%E2%89%A50.2.2--rc.3-8b7cff.svg">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-2563eb.svg">
  <img alt="Python" src="https://img.shields.io/badge/python-3.10%2B-fbbf24.svg">
</p>

> This is not a standalone app. It is a **DSH plugin + coach preset + generic workspace + major packs**.
> The core does not assume a major. Subjects, wrong-book paths, mind-map directories, and exam dates come from `05-工具/工作台配置.json`.
> Control Science is included as a complete example pack; law, mechanical engineering, medicine, and computer science can use the same structure.

## What changed in v1.0

The old version was hard-coded for "Measurement & Control → Control Theory graduate entrance exam". v1.0 splits it into:

| Layer | Contents | Major-specific? |
|---|---|---|
| Generic core | five right-sidebar panels, 15 switches, daily loop, spaced repetition, wrong-question queue, notes, videos, resources, Vibe lessons | No |
| Workspace config | `05-工具/工作台配置.json`: major, subjects, wrong book, mind-map dirs, question banks, exam phases | One per workspace |
| Generic skills | `study-coach`, `concept-tutor`, `socratic-tutor`, `sim-lab`, `exam-roadmap`, `research-entry`, `major-pack-builder` | No |
| Major pack | `packs/control/`: control workspace, 7 control skills, legacy control preset | Yes, replaceable |

The plugin package name `dsh-control-workbench` and the `/api/control-workbench/*` routes are kept for backward compatibility. User-facing labels, default template, and skill routing are generic.

## Features

- **Study dashboard**: streaks, today's minutes, due reviews, due wrong questions, 12-week heatmap, subject quotas, note summary.
- **Resources**: mind maps discovered from `subjects[].mindmap_dirs`; question banks, formula cards, and cockpit shown only if present.
- **Video library**: local videos/links, categories, progress, markers, speed, loop, autoplay, subtitles, background audio.
- **Vibe lessons**: step-by-step micro-lessons from `05-工具/可视化课程/*.json`.
- **Immersive Study (v1.11)**: 16 local dynamic wallpapers — each of the 16 themes (3 still + 13 animated) ships a seamless 1280×720 / 24fps loop video and a first-frame poster served by `GET /api/control-workbench/immersive-wallpaper?theme=<id>&kind=video|poster` (ETag / Range). The wallpaper layer fades in only after the poster or video is ready; a failed video falls back to the still poster, missing assets keep the original CSS scenes, slow networks degrade after 9s, and `prefers-reduced-motion` loads posters only. Theme dots use poster thumbnails; per-theme veil keeps text readable; focus timer with completion toast, dialog focus trap, keyboard / ARIA support, mobile theme strip. *(Synced in open-source plugin v1.11.0: wallpaper assets and streaming route are included.)*
- **Current task board (v1.11)**: the three-column board lists concrete, actionable tasks first — calendar todos and exam nodes, today's study target driven by the quick-setup `dailyMinutes`, weekly subject quotas, due reviews and wrong questions item by item, and weak points — plus local tasks you add yourself. Plan, target and phase background cards fold into a collapsible summary at the bottom of each column, and every card links straight to its module. *(Synced in v1.11.0.)*
- **Deletion & customization (v1.11)**: delete custom Markdown notes under `06-笔记` (built-in documents and README are protected; `笔记.py delete --id` is included in the generic workbench), delete explain outputs inside `06-笔记/详解`, and removing a local video also removes its file and sidecar `.srt/.vtt` subtitles (URL-only entries remove the record only); plan removal pauses first and rolls back on failure. Class periods can be edited per term via `schedule-calendar` `update_periods` / `reset_periods` (12 periods, format and order validated). Preferences can be exported / restored as JSON without study ledgers, global `Ctrl/⌘+K` search includes schedule and calendar items, and the v81 typography system adds site-wide font tokens, font-family / line-height choices with live preview and refined Markdown typography.
- **15 switches**: skill switches are hard (directory moves), behavior switches are soft (persona obeys).
- **Local-first**: Markdown / CSV / JSON ledgers; no upload of study data.

## Quick start

Requirements: Windows 10/11, DSH Desktop `>= 0.2.2-rc.3` launched at least once, Python 3.10+, Node.js 18+.

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-study-workbench.git
cd dsh-study-workbench

# Generic workspace
node scripts/install.mjs

# Control Science example pack
node scripts/install.mjs --pack control

# List packs
node scripts/install.mjs --list-packs

# Scaffold your own major
node scripts/new-major.mjs Law --id law --dir 01-Law
node scripts/install.mjs --pack law
```

Default roots:

- generic: `%USERPROFILE%\study-workbench`
- control pack: `%USERPROFILE%\study-workbench-control`

The installer never overwrites an existing workspace; use `--force-workbench` (backup first) if you really mean it.

After installation, fully quit DSH (window + tray), reopen it, and choose the **Study Workbench Coach** preset.

## Workspace config

`05-工具/工作台配置.json` is the single source for major-specific paths:

```json
{
  "version": 1,
  "name": "DSH Study Workbench",
  "major": "Law",
  "exam": { "name": "Bar Exam", "date": "2027-09-19", "phases": [] },
  "subjects": [
    {
      "id": "major",
      "name": "Civil Law",
      "dir": "01-Civil-Law",
      "wrong_book": "01-Civil-Law/错题本.md",
      "mindmap_dirs": ["01-Civil-Law/思维导图"],
      "question_bank": "05-工具/题库.md",
      "calc_bank": "05-工具/计算题.md"
    }
  ],
  "note_subjects": ["未分类", "Civil Law", "Criminal Law", "English", "规划", "复盘"]
}
```

The plugin, `brief.mjs`, `笔记.py`, `错题重做.py`, `薄弱点.py`, `动态规划.py`, and `看板数据.py` all read this file. If it is missing, legacy control workspaces fall back to `01-自动控制原理/错题本.md`.

## Common commands

```powershell
node 05-工具\brief.mjs
python 05-工具\科目.py list
python 05-工具\复习调度.py due
python 05-工具\错题重做.py due
python 05-工具\打卡.py done --subject "专业课" --min 45 --tasks 3

python 05-工具\看板数据.py --out 05-工具\看板数据.json
python 05-工具\笔记.py build

node scripts/check.mjs
```

## Repository layout

```text
plugin/dsh-control-workbench/   # DSH plugin (legacy package name)
preset/study-workbench/         # generic coach preset
skills/                         # 7 built-in generic skills (Blender optional)
workbench/                      # generic workspace template
packs/control/                  # Control Science example pack
scripts/install.mjs             # installer with --pack
scripts/new-major.mjs           # scaffold a major pack
scripts/check.mjs               # repository checks
docs/                           # installation, architecture, panels, workflows, privacy
```

## Design principles

- **Config-driven**: no major paths hard-coded in the core.
- **Pack isolation**: control content lives in `packs/control/`, not in the default template.
- **Backward compatible**: old package name, routes, pointer files, and control paths still work.
- **Never overwrite user data**: the installer fills missing files only.
- **Verifiable actions**: every planned task says what "done" means.

## Boundaries

- Not a school LMS; it does not replace course platforms.
- Exam policies, quotas, and deadlines must be checked against official sources.
- Medical, legal, and financial content is for study explanation only, not professional advice.
- 3D modeling requires Blender and the `blender-modeling` skill; other features work without it.

## Docs

- [Installation and packs](docs/installation.md)
- [Architecture and config](docs/architecture.md)
- [Panels](docs/panels.md)
- [Workflows](docs/workflows.md)
- [Privacy](docs/privacy.md)
- [Screenshots](docs/screenshots.md)

## License

MIT. See [LICENSE](LICENSE).
