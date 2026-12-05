# 五个面板与 15 个开关

右侧栏注册五个标签页，「学习设置」是 DSH 设置里的独立分区，不计入五个面板。

## 面板总览

### 学习

看板主页，数据来自 `/api/control-workbench/status`：

- 打卡连续天数、今日分钟、本周时长；
- 到期复习（长期 / 冲刺分列）；
- 到期错题、错题队列；
- 12 周热力图与科目配额；
- 笔记汇总、今日一题、学习计划、阶段进度；
- 主科目名称和错题本路径来自 `workbench.subjects[0]`。

### 每日学习

按日期回看：

- 当天笔记与正文；
- 当天学习分钟、任务数；
- 阶段进度与考试倒计时；
- 没有记录的日期显示空状态，不编造数据。

### 学习资源

按配置扫描，不假设专业：

- 思维导图：`subjects[].mindmap_dirs`，按科目分组；组顺序只有「全流程」固定，其他按字母序；
- 题库 / 计算题：主科目的 `question_bank` / `calc_bank`，0 题时显示空状态；
- 公式卡：`05-工具/公式卡片.csv`；
- 驾驶舱：`05-工具/学习驾驶舱.html` 存在才显示；
- 仿真图：`02-仿真实验/out/` 存在才扫描。

### 网课

- 本地视频、http/https 链接、扫描目录三种导入；
- 分类增删改，删分类把视频移到「未分类」；
- 播放器：进度、重点节点、0.5–2x、循环、连播、字幕、后台音频；
- 关闭保存进度，重开续播；
- 视频下方「重点笔记」可编辑；
- 「边看边问 AI」自动带标题、分类、当前时间和重点笔记。

### Vibe 学习

- 读 `05-工具/可视化课程/*.json`；
- 一次一步展示概念、例子、检查点；
- 划词追问、复述检查；
- 目录不存在时显示空状态，不报 500。

## 15 个功能开关

### 8 个技能开关（硬开关）

关闭时把技能目录从 `skills/` 搬到 `skills-off/`，重启 DSH 后技能不可见。

| id | 标签 | 对应技能 |
|---|---|---|
| `coach` | 学习流程教练 | `study-coach` |
| `theory` | 概念讲解与解题批改 | `concept-tutor` |
| `tutor` | 追问讲解与诊断补强 | `socratic-tutor` |
| `simlab` | 仿真实验 | `sim-lab` |
| `model` | 三维建模 | `blender-modeling` |
| `pack` | 专业包构建 | `major-pack-builder` |
| `kaoyan` | 考试规划与择校 | `exam-roadmap` |
| `research` | 科研入门 | `research-entry` |

> 8 个技能开关 + 7 个行为开关 = 15 个。控制包另有 7 个专用技能，不走这 8 个开关。

### 7 个行为开关（软开关）

关闭时人设遵守，但不搬目录。

| id | 标签 | 关闭后 |
|---|---|---|
| `web` | 联网检索 | 不用联网检索 |
| `schedule` | 定时提醒 | 不创建定时任务 |
| `ask` | 主动提问与追问 | 不用 ask_user，改正文轻提问 |
| `todo` | 任务清单 | 不用 todo_write |
| `cockpit` | 看板数据与诊断 | 不引用看板数据 / 诊断.py / 学习档案 |
| `quiz` | 抽测自测 | 不主动抽题考问 |
| `mindmap` | 思维导图 | 不引用 / 不重建导图 |

## 三级优先级

1. **DSH 宿主 / 插件故障**：面板降级，不影响会话。
2. **工作台配置**：科目、错题本、导图路径以 `工作台配置.json` 为准；缺失才回退旧控制路径。
3. **开关状态**：技能开关硬生效；行为开关由人设遵守，不拦截底层工具。

## 开关与技能目录

`toggle_workbench.mjs` 维护映射：

```text
coach    ↔ skills/study-coach
theory   ↔ skills/concept-tutor
tutor    ↔ skills/socratic-tutor
simlab   ↔ skills/sim-lab
model    ↔ skills/blender-modeling
pack     ↔ skills/major-pack-builder
kaoyan   ↔ skills/exam-roadmap
research ↔ skills/research-entry
```

控制包的 7 个技能不映射到通用开关；安装控制包时由安装器整体复制，用户可手动停用。

## 设置页

「学习设置」分区：

- 15 个开关的状态与说明；
- 工作台根目录、插件版本、配置文件是否可读；
- 「重新加载」按钮；
- 开关写入 `05-工具/插件开关.yaml` 的 `study-workbench-switches` 段，兼容旧键 `control-workbench-switches`。
