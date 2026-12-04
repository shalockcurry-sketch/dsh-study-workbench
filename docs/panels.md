# 五个面板与 15 个开关

## 面板总览

### 控制学习

学习工作台的主面板，集中显示：

- 连续打卡天数、今日学习分钟与目标完成度；
- 到期复习与到期错题队列；
- 长期科目本周配额与冲刺科目每日配额；
- 学习计划卡：考研 / 六级 / 其他科目的独立状态；
- **自动规划总开关**：关闭只停自动排程，保留已配置的计划状态、时长和科目分配。

计划卡上的开关与 `05-工具/规划配置.json` 的 `auto_plan` 对应。关闭后不会自动改写 `00-规划/动态周计划.md`，但计划本身不会被删除。

### 每日学习

按日期查看：

- 当天笔记正文与学习分钟；
- 阶段进度（P0–P7）；
- 导入 PDF、图片、Markdown、TXT 后，在带农历小字的整月学习日历里预览；
- 当天完成了哪些任务、哪些还没做。

### 学习资源

以「知识地图」的形式组织笔记与导图：

- 科目 → 分类树；
- 卡片 / 列表 / 关系图谱三种视图；
- 搜索、排序、收藏、掌握标记；
- 导图详情可改分类和标签；
- 支持沉浸查看、拖拽平移、滚轮缩放、Mermaid 结构大纲与源码查看；
- 自测闪卡：由导图结构自动出卡，三档自评 + 本地间隔复习，可导出 Anki CSV。

### 网课

本地视频库与播放器：

- 分类管理：新建 / 改名 / 删除；删除分类会把视频移到「未分类」；
- 导入：本地上传（建议 ≤300 MB）、http/https 链接、扫描目录；
- B 站分 P 课程建议先下载为本地 MP4，再按本地条目导入；
- 播放器：进度条拖动、重点节点、0.5–2× 倍速、循环、自动连播、后台音频；
- 字幕：上传 SRT 自动转 VTT，扫描同名 `.srt/.vtt` 自动挂载；
- 视频下方「重点笔记」可直接编辑保存 Markdown；
- 「边看边问 AI」会把标题、分类、当前时间和笔记填入当前对话。

### Vibe 学习

可视化微课：

- 一次只讲一步，每步配一张图；
- 支持 flow / formula / compare / table / curve / diagram / pole 等视觉类型；
- 划词追问、复述关键词检查；
- 本地记录学习进度；
- 课程库放在 `05-工具/可视化课程/*.json`，可让 AI 备课生成新课程。

## 15 个功能开关

开关位于 DSH 设置页的「控制设置」分区，也可以在命令行管理：

```powershell
node "$env:CONTROL_WORKBENCH_ROOT\05-工具\toggle_workbench.mjs" list
node "$env:CONTROL_WORKBENCH_ROOT\05-工具\toggle_workbench.mjs" on coach
node "$env:CONTROL_WORKBENCH_ROOT\05-工具\toggle_workbench.mjs" off mindmap
```

### 8 个技能开关

| ID | 名称 | 关闭后的行为 |
| --- | --- | --- |
| `coach` | 学习流程教练 | 不做每日闭环、计划闸门、复习调度、周复盘 |
| `theory` | 概念讲解与解题批改 | 不加载自控原理技能，只做通用答疑 |
| `tutor` | 追问讲解与诊断补强 | 不做六段讲解、主动提问、掌握诊断 |
| `simlab` | 仿真实验 | 不生成/修改仿真脚本与实验报告数据 |
| `model` | 三维建模 | 不加载 Blender 技能；需要另装 `blender-modeling` |
| `measurement` | 测控基础 | 不加载传感器/误差/信号调理技能 |
| `kaoyan` | 考研规划与择校 | 不做择校、时间轴、真题策略、复试规划 |
| `research` | 科研入门 | 不做文献检索、精读、复现、导师联系 |

技能开关是**硬开关**：插件会把对应技能目录在 `$DSH_HOME/skills` 与 `$DSH_HOME/skills-off` 之间移动，会话里直接看不到该技能。

### 7 个行为开关

| ID | 名称 | 关闭后的行为 |
| --- | --- | --- |
| `web` | 联网检索 | 不主动联网查资料 |
| `schedule` | 定时提醒 | 不创建定时任务 |
| `ask` | 主动提问 | 不主动追问/自测，改为正文轻提问 |
| `todo` | 任务清单 | 不使用任务清单工具 |
| `cockpit` | 驾驶舱/诊断 | 不引用驾驶舱、诊断脚本、学习档案 |
| `quiz` | 抽测自测 | 不主动抽题考问 |
| `mindmap` | 思维导图 | 不引用也不重建导图 |

行为开关是**软开关**：写入 `05-工具/插件开关.yaml`，由教练人设遵守。

## 三级优先级

```text
全局默认（设置页 / 插件声明）
        ↓ 被覆盖
本会话覆盖（workspace_auto.mjs 写入 05-工具/会话开关/<session>.yaml）
        ↓ 被覆盖
用户显式指令（“本会话关掉 X”）
```

- 会话工作区在工作台目录下 → 自动启用 15 项（尊重全局关掉的项）；
- 会话工作区在其他目录 → 默认 15 项全关，只当普通助教；
- 用户显式说“本会话打开/关掉 X” → 记为 manual 覆盖，跨自动检测保留；
- 所有改动在重启 DSH 后对技能目录完全生效。

## 开关与技能的对应

```text
coach        → control-study-coach
theory       → auto-control-theory
tutor        → control-socratic-tutor
simlab       → control-sim-lab
measurement  → measurement-signal-foundation
kaoyan       → control-kaoyan-roadmap
research     → control-research-entry
model        → blender-modeling（第三方，可选）
```
