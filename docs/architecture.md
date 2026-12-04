# 架构说明

## 总览

这个项目由四个可以独立理解的层组成：

```text
┌──────────────────────────────────────────────────────────────┐
│ DSH 宿主（桌面版）                                            │
│  插件系统 / 右侧栏 / 设置页 / Agent 预设 / 会话工作区           │
└───────────────┬──────────────────────────────────────────────┘
                │ 加载 bundle + client 注入
┌───────────────▼──────────────────────────────────────────────┐
│ plugin/dsh-control-workbench                                 │
│  lib/index.js   服务端：文件读写、Python 调用、REST 路由       │
│  lib/client.js  客户端：五个右侧栏面板、设置分区、主题与交互    │
│  cordis.patch.yml  15 个开关默认值 + bundle 声明               │
└───────┬───────────────────────────────┬──────────────────────┘
        │ 读写                          │ 读取人设与开关
┌───────▼──────────────┐       ┌────────▼─────────────────────┐
│ workbench/           │       │ preset/control-study-workbench│
│  00-规划              │       │  agent.cordis.yml             │
│  01-自动控制原理       │       │  （教练人设 + 工具行 + 流程）  │
│  02-仿真实验           │       └────────┬─────────────────────┘
│  03-测控基础           │                │ 加载
│  05-工具（台账/脚本）  │       ┌────────▼─────────────────────┐
│  06-笔记               │       │ skills/                       │
│  07-建模               │       │  7 个学习技能                  │
└──────────────────────┘       └──────────────────────────────┘
```

## 插件服务端（`lib/index.js`）

职责是**把本地文件变成 DSH 可调用的路由与工具**：

- 解析工作台根目录：`CONTROL_WORKBENCH_ROOT` → `$DSH_HOME/control-workbench-root.txt` → `~/study-workbench`；
- 读取/写入 `05-工具/插件开关.yaml`，把 15 个开关同步给设置页；
- 调用 Python 脚本生成看板数据、科目列表、计划、复习、错题、笔记索引；
- 提供 REST 路由给客户端面板：
  - `/api/control-workbench/status` 看板数据
  - `/api/control-workbench/mode` 学习模式
  - `/api/control-workbench/subjects` 科目
  - `/api/control-workbench/plans` 计划
  - `/api/control-workbench/ledger` 台账
  - `/api/control-workbench/explain` 详解工坊
  - `/api/control-workbench/vibe-lessons` 可视化微课
  - `/api/control-workbench/videos`、`/video-import`、`/video-stream`、`/video-subtitle` 网课
- 所有文件操作限定在工作台目录内；不向外部服务发送台账内容。

插件服务端不注入 DSH 服务，避免插件异常影响宿主启动；错误以 JSON 返回给客户端。

## 插件客户端（`lib/client.js`）

客户端是一个由 DSH 打包的 React 模块，通过 `dsh.client.inject` 注入：

- `@deepseek-ai/dsh-client-ui-settings`
- `@deepseek-ai/dsh-client-ui-layout`
- `@deepseek-ai/dsh-client-ui-sidebar`
- `@deepseek-ai/dsh-client-ui-sidebar-right`

包含：

- 设置页「控制设置」分区（15 个开关）；
- 右侧栏五个标签页；
- 沉浸学习全屏层（14 套纯 CSS 场景、专注计时、今日统计）；
- 网课播放器、知识地图查看器、Vibe 微课、详解工坊等交互。

## 教练预设（`preset/control-study-workbench`）

`agent.cordis.yml` 是一份 DSH agent 平面配置，主要包含：

- `persona`：教练人设、功能开关优先级、每日闭环规则、学习模式（plan/free）；
- 工具行：`web`、`schedule`、`ask`、`todo`、`cockpit`、`quiz`、`mindmap` 等行为开关；
- 技能列表：7 个学习技能 + 可选的三维建模技能；
- 会话启动动作：调用 `workspace_auto.mjs` 判断当前工作区，自动启用或关闭工作台能力。

`preset.yml` 是预设的展示元数据（名称、描述、排序）。

## 技能（`skills/`）

每个技能是一个独立目录，核心是 `SKILL.md`，部分技能带 `references/` 或 `scripts/`：

| 目录 | 触发场景 |
| --- | --- |
| `control-study-coach` | 今天学什么、复习安排、周复盘、计划闸门 |
| `auto-control-theory` | 自控概念、推导、解题、批改 |
| `control-socratic-tutor` | 详细讲解、追问、掌握诊断、详解工坊 |
| `control-sim-lab` | 仿真实验、出图、实验报告数据 |
| `measurement-signal-foundation` | 传感器、误差、信号调理、采样 |
| `control-kaoyan-roadmap` | 择校、时间轴、真题策略、复试 |
| `control-research-entry` | 文献检索、精读、复现、联系导师 |

技能通过 `$env:CONTROL_WORKBENCH_ROOT` 访问工作台，不绑定某台电脑的绝对路径。

## 工作台（`workbench/`）

工作台是**数据层**，不依赖 DSH 也能读写：

| 目录 | 内容 | 主要消费者 |
| --- | --- | --- |
| `00-规划` | 总规划、全流程导图、动态周计划 | 教练、计划卡 |
| `01-自动控制原理` | 知识地图、章节笔记、错题本、16 组导图 | 理论技能、学习资源面板 |
| `02-仿真实验` | 6 个 Python 脚本与输出图 | 仿真技能 |
| `03-测控基础` | 传感器/误差/信号笔记与导图 | 测控技能 |
| `04-科研` | 阅读清单模板 | 科研技能 |
| `05-工具` | 台账、题库、脚本、驾驶舱、网课库 | 插件、教练、命令行 |
| `06-笔记` | 示例笔记、详解源与输出、网课示例 | 笔记面板、详解工坊 |
| `07-建模` | GLB 示例、预览图、Blender 说明 | 建模技能 |

## 数据流：一次“今天学什么”

```text
用户提问
  → 教练预设读取 学习模式.json（plan / free）
  → plan：检查 规划配置.json 是否存在 active 且覆盖本周的计划
  → 读取 看板数据.json / 复习记录.csv / 错题复习.json / 学习档案.json
  → 动态规划.py 生成或更新 00-规划/动态周计划.md（仅 active 计划）
  → 输出三件事：新学 / 到期复习 / 错题回炉
  → 完成后写 打卡记录.csv，复习评分写 复习记录.csv
```

## 数据流：一次“这道题怎么做”

```text
用户题目/图片
  → auto-control-theory 或 control-socratic-tutor
  → 六段讲解 / 解题步骤
  → 需要沉淀时写 06-笔记/详解源/<slug>.md
  → 详解.py 生成自包含 HTML（每题一卡、选项/答案/步骤独立、解题路径图）
  → 需要复习时把错因写进 01-自动控制原理/错题本.md
```

## 为什么用文件而不是数据库

- 可以直接用 VS Code / Obsidian / Git 查看和版本化；
- 出问题时能手工修复；
- 迁移只需复制目录；
- AI 读取成本低，不需要额外的数据库驱动；
- 个人数据默认留在本地，不依赖云服务。

代价是并发写入需要串行化。插件对关键写入使用临时文件 + rename，脚本也尽量采用同样方式；多端同时编辑同一文件不在支持范围内。
