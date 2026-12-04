<p align="center">
  <img src="assets/banner.svg" alt="DSH Control Study Workbench" width="100%">
</p>

<h1 align="center">DSH Control Study Workbench</h1>
<p align="center"><strong>A local-first study workbench for control-theory graduate entrance exams, built as a DSH plugin.</strong></p>

> This is a **DSH (DeepSeek Harness) plugin + coach preset + seven study skills + a portable workbench template**, not a standalone application. The UI lives in DSH's right sidebar; the data lives in plain Markdown, CSV and JSON on your own machine.

## What it does

The project connects the daily loop that is usually scattered across note apps, spreadsheets and video players:

- **planning and quotas** → **knowledge maps** → **simulation and question bank** → **spaced review** → **mistake rework** → **weekly retrospective**.

The coach preset reads local ledgers such as `看板数据.json`, `复习记录.csv`, `错题复习.json` and `学习档案.json`, so the AI does not need a cloud copy of your study history.

## Highlights

- **Five sidebar panels**: Control Study, Daily Study, Learning Resources, Online Courses, and Vibe Learning.
- **15 feature switches** in a dedicated DSH settings section: 8 skill switches and 7 behavior switches.
- **Seven study skills**: coach, control theory, Socratic tutoring, simulation lab, measurement foundations, exam roadmap, and research entry.
- **A complete workbench template**: plans, knowledge maps, 16 mind-map PNGs, 6 simulation scripts, 40 multiple-choice questions, 12 calculation problems, a browser cockpit, spaced repetition, mistake queue, course-video player, HTML explanation workshop, and a 3D modeling example.
- **Local-first and inspectable**: no database, no account sync, no proprietary format.

## Screenshots

| Study plan and auto-planning switch | Immersive study · starry night |
| --- | --- |
| ![Study plan](assets/screenshots/study-plan-switch.png) | ![Immersive study](assets/screenshots/immersive-starry.png) |

## Quick start

Requirements: DSH desktop `>= 0.2.2-rc.3`, Node.js 18+, Python 3.10+ (NumPy/SciPy/Matplotlib, optional `control`), Windows 10/11.

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-control-study-workbench.git
cd dsh-control-study-workbench
node scripts/install.mjs
```

The installer copies the workbench template to `%USERPROFILE%\study-workbench`, links the plugin into the DSH `desktop` profile, installs the seven skills, and registers the coach preset. It never overwrites existing notes.

After installation, fully quit and restart DSH, create a session, and choose **“控制学习教练”**. The five panels should appear in the right sidebar.

See the Chinese [README](README.md) and [installation guide](docs/installation.md) for manual steps and custom paths.

## Repository layout

```text
plugin/      DSH plugin package
preset/      Coach agent preset
skills/      Seven standalone study skills
workbench/   Portable study workbench template and demo data
scripts/     Installer and repository checks
docs/        Architecture, panels, workflows, privacy, screenshots
assets/      Banner and screenshots
```

## Scope and limitations

- The sidebar UI requires DSH and its client UI injection points.
- The workbench scripts are best tested on Windows PowerShell; Linux/macOS need path and command adjustments.
- Exam dates, subject lists and score lines in the template are examples only. Always check the target university's current admissions catalogue.
- The repository does **not** include Bilibili course videos, promotional videos, DSH installers, or any third-party copyrighted course material.

## License

[MIT](LICENSE) © 2026 shalockcurry-sketch
