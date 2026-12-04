<p align="center">
  <img src="assets/banner.svg" alt="控制学习工作台" width="100%">
</p>

<h1 align="center">控制学习工作台</h1>
<p align="center"><strong>DSH Control Study Workbench</strong> · 把测控→控制考研的学习流程，做成一个可安装、可扩展、数据留在本地的桌面工作台。</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-5eead4.svg"></a>
  <img alt="DSH" src="https://img.shields.io/badge/DSH-%E2%89%A50.2.2--rc.3-8b7cff.svg">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-2563eb.svg">
  <img alt="Python" src="https://img.shields.io/badge/python-3.10%2B-fbbf24.svg">
</p>

> 这是一个 **DSH（DeepSeek Harness）插件 + 教练预设 + 7 个学习技能 + 工作台模板** 的组合项目，不是一个独立 App。  
> 它把“今天学什么、学到哪、哪里薄弱、下一步复习什么”串成每日闭环，同时保留 Markdown / CSV / JSON 这些可读、可迁移的本地文件。

---

## 它解决什么问题

考研备考最容易失控的不是“没有资料”，而是：

- 计划、笔记、题库、错题、网课、仿真脚本散落在不同软件里；
- 知道要复习，但不知道今天该复习哪一章、哪道错题；
- 看完了课，却没有一个地方记录“我到底掌握了没有”；
- 想用 AI 辅导，却每次都要重新解释自己的进度和薄弱点。

这个项目把上述内容收进一个工作台：**计划与配额 → 知识地图 → 仿真/题库 → 间隔复习 → 错题回炉 → 周复盘**。AI 通过 DSH 的技能与预设读取这些本地台账，不需要把个人数据上传到第三方服务。

## 界面预览

| 学习计划与自动规划开关 | 沉浸学习 · 星河夜航 |
| --- | --- |
| ![学习计划](assets/screenshots/study-plan-switch.png) | ![沉浸学习](assets/screenshots/immersive-starry.png) |

<p align="center"><em>14 套纯 CSS 场景主题中的一部分（早期主题拼图，含晨雾森林、樱花晴空、动漫晚霞、海边黄昏、星河夜航）：</em></p>

![主题拼图](assets/screenshots/theme-contact-sheet.jpg)

## 核心能力

### 1. 五个右侧栏面板

| 面板 | 作用 |
| --- | --- |
| **控制学习** | 打卡连续天数、到期复习、科目配额、错题队列、学习计划卡与自动规划总开关 |
| **每日学习** | 按日期查看笔记正文、学习分钟与阶段进度；支持 PDF、图片、Markdown、TXT 导入与整月日历预览 |
| **学习资源** | 知识地图：科目→分类树、卡片/列表/关系图谱三种视图、搜索排序、收藏与掌握标记 |
| **网课** | 本地视频库、链接导入、目录扫描、断点续播、重点节点、倍速/循环/连播、字幕、后台音频、视频下方 Markdown 笔记 |
| **Vibe 学习** | 可视化微课：一次只讲一步、每步配图、划词追问、复述关键词检查与本地进度 |

插件还会在 DSH 设置页注册独立的 **「控制设置」** 分区，提供 **15 个功能开关**：

- **8 个技能开关**：学习流程教练、概念讲解与解题批改、追问讲解与诊断补强、仿真实验、三维建模、测控基础、考研规划与择校、科研入门；
- **7 个行为开关**：联网检索、定时提醒、主动提问、任务清单、驾驶舱/诊断、抽测自测、思维导图。

开关分三级：**工作区自动判定 → 本会话覆盖 → 全局默认**。工作台目录下自动启用，其他工作区默认退化为普通助教。

### 2. 七个学习技能

| 技能 | 负责什么 |
| --- | --- |
| `control-study-coach` | 每日闭环、计划闸门、复习调度、周复盘 |
| `auto-control-theory` | 自动控制原理概念、推导、解题与批改 |
| `control-socratic-tutor` | 六段讲解、追问、掌握诊断、薄弱点补强 |
| `control-sim-lab` | Python 控制仿真、出图、实验报告数据 |
| `measurement-signal-foundation` | 传感器、误差与不确定度、信号调理、采样 |
| `control-kaoyan-roadmap` | 考研择校、时间轴、真题策略、复试 |
| `control-research-entry` | 文献检索、论文精读、复现、联系导师 |

> 三维建模开关对应第三方 `blender-modeling` 技能；本仓库不附带 Blender 本体，未安装时该开关不生效。

### 3. 工作台模板

`workbench/` 是一套可以直接使用、也可以改成自己节奏的学习工作台：

- **规划**：`00-规划/` 中的总规划、全流程导图与动态周计划模板；
- **自动控制原理**：知识地图、章节笔记、错题本模板、16 组思维导图 PNG 与源 Markdown；
- **仿真实验**：6 个 Python 脚本与输出图，覆盖一阶/二阶系统、PID、根轨迹、频域等；
- **测控基础**：传感器、误差、信号调理笔记与导图；
- **题库**：40 道选择题 + 12 道计算大题，带折叠详解；
- **学习驾驶舱**：浏览器本地存储的进度面板、热力图、今日一题与学习档案导出；
- **复习与错题**：四档间隔复习（again / hard / good / easy）+ 错题 1/2/4/14 天重做队列；
- **详解工坊**：把题库、计算题或任意 Markdown 排成每题一卡、自带解题路径图的自包含 HTML；
- **网课播放器**：本地视频、断点续播、节点、字幕、倍速、连播、后台音频；
- **三维建模示例**：一个 20 mm 立方体的 GLB 与预览图，附 Blender 工作流说明。

## 目录结构

```text
dsh-control-study-workbench/
├─ plugin/dsh-control-workbench/   # DSH 插件（服务端 + 客户端 + cordis.patch.yml）
├─ preset/control-study-workbench/ # 「控制学习教练」Agent 预设
├─ skills/                         # 7 个可独立安装的学习技能
├─ workbench/                      # 工作台模板：规划、笔记、仿真、题库、工具、示例数据
├─ scripts/                        # 安装器与仓库体检
├─ docs/                           # 架构、面板、工作流、安装、隐私说明
├─ assets/                         # README 横幅与截图
└─ .github/workflows/              # CI：JSON / Python / Node 体检
```

## 快速开始

### 前置条件

- **DSH 桌面版**，且版本满足 `dsh >= 0.2.2-rc.3`；
- **Node.js 18+**（安装器与命令行工具）；
- **Python 3.10+**（工作台脚本）；仿真脚本需要 `numpy`、`scipy`、`matplotlib`，部分控制实验需要 `control`；
- **Windows 10/11**（当前主要在 Windows 上验证；Node/Python 脚本本身尽量保持跨平台）。

### 一键安装

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-control-study-workbench.git
cd dsh-control-study-workbench
node scripts/install.mjs
```

安装器会：

1. 把 `workbench/` 复制到 `%USERPROFILE%\study-workbench`（已存在则保留，不覆盖笔记）；
2. 在 `%USERPROFILE%\.dsh\control-workbench-root.txt` 写入工作台指针；
3. 把插件以 junction 方式链接进 DSH 的 `desktop` profile，并登记 dependency 与 bundle；
4. 把 7 个技能复制到 `%USERPROFILE%\.dsh\skills`（已存在则跳过）；
5. 把教练预设复制到 `%USERPROFILE%\.dsh\.agent-presets\control-study-workbench`，并在 profile 的 `cordis.patch.yml` 追加声明（已声明则跳过）。

自定义路径：

```powershell
node scripts/install.mjs --workbench "D:\我的学习工作台" --dsh-home "%USERPROFILE%\.dsh" --profile desktop
```

安装完成后：

1. **完全退出 DSH**（窗口 + 托盘），再重新打开；
2. 新建会话，在模式里选择 **「控制学习教练」**；
3. 右侧栏应出现「控制学习」「每日学习」「学习资源」「网课」「Vibe 学习」；
4. 设置页 →「控制设置」里可以逐项开关功能。

建议把工作台根目录写入环境变量，方便在终端直接使用技能里的命令：

```powershell
setx CONTROL_WORKBENCH_ROOT "%USERPROFILE%\study-workbench"
```

### 手动安装（脚本不适用时）

1. 复制 `workbench/` 到你的工作台目录；
2. 把 `plugin/dsh-control-workbench` 链接或复制到 `%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-control-workbench`；
3. 在 profile 的 `package.json` 中加入 `"dsh-control-workbench": "link:<插件绝对路径>"`，并把 `dsh-control-workbench` 加入 `dsh.profile.bundles`；
4. 把 `skills/*` 复制到 `%USERPROFILE%\.dsh\skills`；
5. 把 `preset/control-study-workbench` 复制到 `%USERPROFILE%\.dsh\.agent-presets\control-study-workbench`，并按 `agent.cordis.yml` 在 `cordis.patch.yml` 中声明预设；
6. 重启 DSH。

## 常用命令

所有命令默认在工作台根目录执行；没有设置环境变量时，把 `$env:CONTROL_WORKBENCH_ROOT` 换成实际路径。

```powershell
# 每天的顺序：简报 → 科目 → 到期复习 → 到期错题 → 打卡
node "$env:CONTROL_WORKBENCH_ROOT\05-工具\brief.mjs"
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\科目.py" list
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\复习调度.py" due
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\错题重做.py" due
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\打卡.py" done --subject "自动控制原理" --min 45 --tasks 3

# 生成看板数据 / 笔记索引
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\看板数据.py" --out "$env:CONTROL_WORKBENCH_ROOT\05-工具\看板数据.json"
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\笔记.py" build

# 生成详解 HTML
python "$env:CONTROL_WORKBENCH_ROOT\05-工具\详解.py" "$env:CONTROL_WORKBENCH_ROOT\05-工具\题库.md" --out "$env:CONTROL_WORKBENCH_ROOT\06-笔记\详解\题库-详解.html" --title "自动控制原理题库"

# 仓库体检
node scripts/check.mjs
```

## 设计原则

- **本地优先**：计划、打卡、错题、复习、网课进度都是本地 Markdown / CSV / JSON；插件只读写工作台目录。
- **可读、可迁移**：不把数据锁进数据库；换电脑时复制整个工作台目录即可。
- **AI 是教练，不是魔法**：技能负责流程和提问，具体进度以 `05-工具/` 里的台账与 `学习档案.json` 为准。
- **不覆盖用户内容**：工作台模板只在目标不存在时复制；安装器不覆盖已有笔记。
- **示例与个人数据分离**：仓库只带模板、示例题、示例笔记和一段 5 秒示例视频，不含真实学习记录、网课课程或宣传片。

## 适用边界

- 这是一个 **DSH 插件生态项目**，离开 DSH 无法单独运行右侧栏 UI 与预设；
- 插件客户端依赖 DSH 的 `@deepseek-ai/dsh-client-ui-*` 注入点，DSH 大版本升级后可能需要适配；
- 工作台脚本在 Windows PowerShell 下验证最充分；Linux/macOS 需要把路径分隔符与 `setx` 等命令换成对应写法；
- 题库与规划是 **模板/示例**，不是某所学校当年的招生信息；院校、科目、分数线请以目标校研究生院当年招生目录为准；
- 仓库不包含 B 站课程视频、宣传片、DSH 安装包或任何第三方受版权保护的课程资源。

## 文档

- [安装与升级](docs/installation.md)
- [架构说明](docs/architecture.md)
- [五个面板与 15 个开关](docs/panels.md)
- [每日/每周工作流](docs/workflows.md)
- [隐私与数据边界](docs/privacy.md)
- [截图与视觉说明](docs/screenshots.md)

## 贡献

欢迎提交 issue、改进技能提示词、补充题目或适配新的 DSH 版本。开始前请读 [CONTRIBUTING.md](CONTRIBUTING.md)。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告。

## License

[MIT](LICENSE) © 2026 shalockcurry-sketch

## 致谢

- [DeepSeek Harness](https://github.com/deepseek-ai) 提供插件、预设与右侧栏扩展机制；
- Python 科学栈（NumPy / SciPy / Matplotlib / control）支撑仿真脚本；
- Blender 支撑可选的三维建模工作流；
- 所有题目、笔记、场景主题与截图均为本项目自建或使用公开工具生成，未复制第三方课程与影视素材。
