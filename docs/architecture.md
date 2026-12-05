# 架构说明

## 总览

```text
DSH 宿主
  ├─ 插件 dsh-control-workbench（包名保留兼容）
  │   ├─ lib/index.js   服务端：读台账、跑 Python、提供 Fetch 路由
  │   └─ lib/client.js  客户端：右侧栏五个面板 + 设置页 15 个开关
  ├─ 预设 preset/study-workbench
  └─ 技能 skills/<通用技能>  +  packs/<id>/skills/<专业包技能>

工作台目录（默认 ~/study-workbench）
  ├─ 05-工具/工作台配置.json     ← 专业、科目、路径的唯一来源
  ├─ 01-专业课/ …                ← 通用模板；专业包可替换
  ├─ 05-工具/*.py / *.csv / *.json
  └─ 06-笔记/
```

插件不注入 DSH 服务，所有副作用都是文件级：读写工作台、搬移技能目录、写开关状态。插件出错不能影响宿主启动。

## 通用核心与专业包

| 层 | 位置 | 职责 |
|---|---|---|
| 通用核心 | `plugin/`、`preset/study-workbench/`、`skills/`、`workbench/` | 面板、开关、每日闭环、复习/错题/笔记/网课、通用技能 |
| 工作台配置 | `workbench/05-工具/工作台配置.json` | 专业名、科目、错题本、导图目录、题库、考试阶段 |
| 专业包 | `packs/<id>/` | 完整工作台模板 + 专业特有技能 + 可选预设 |

安装器 `scripts/install.mjs`：

- 默认复制 `workbench/`；
- `--pack control` 复制 `packs/control/workbench/`，并安装 `packs/control/skills/`；
- 核心技能 `skills/` 始终安装；
- 预设 `preset/study-workbench/` 始终安装；
- 已有工作台不覆盖，`--force-workbench` 先备份。

## 插件服务端（`lib/index.js`）

关键模块：

- `resolveWorkbenchRoot()`：新环境变量 → 旧环境变量 → 新/旧指针文件 → `~/study-workbench`。
- `readWorkbenchConfig()`：读 `05-工具/工作台配置.json`；缺失时按 `01-自动控制原理` 推断旧版控制模板。
- `primarySubject()` / `wrongBookId()`：所有错题本、题库、知识地图路径从配置取。
- `handleResourcesRequest()`：按 `subjects[].mindmap_dirs` 扫描导图；题库/计算题/公式卡/驾驶舱按存在与否返回。
- `isAllowedResource()`：只允许配置里的导图目录、`02-仿真实验/out/`、`06-笔记/详解/`。
- 路由前缀仍是 `/api/control-workbench/*`，避免旧客户端与旧书签失效。

## 插件客户端（`lib/client.js`）

- 五个标签页：学习看板、学习资源、网课、Vibe 学习、学习设置。
- 看板数据从 `/api/control-workbench/status` 取；响应里带 `workbench` 配置，前端据此显示主科目与错题本。
- 技能路由文案使用通用技能名（`study-coach`、`socratic-tutor` 等），控制包用户仍可通过控制技能获得专用流程。
- 15 个开关与 `cordis.patch.yml`、`toggle_workbench.mjs`、`workspace_auto.mjs` 三处保持一致。

## 教练预设（`preset/study-workbench`）

预设只贡献 agent 平面：人设、技能路由、计划闸门、课程/休息硬约束、数据边界。它不绑定专业，第一动作是读 `工作台配置.json`。

旧版控制预设保留在 `packs/control/preset/control-study-workbench/`，不默认安装。

## 技能（`skills/`）

通用技能 7 个：

- `study-coach`：流程总控；
- `concept-tutor`：概念讲解与批改；
- `socratic-tutor`：追问、诊断、拍题；
- `sim-lab`：仿真与数据处理；
- `exam-roadmap`：考试规划与择校；
- `research-entry`：科研入门；
- `major-pack-builder`：专业包构建。

`blender-modeling` 由 DSH 的 Blender 插件提供，可选；控制包的 7 个技能在 `packs/control/skills/`，不与通用技能重名。

## 数据流：一次“今天学什么”

1. 预设读 `学习模式.json`：`free` 跳过计划闸门。
2. `规划.py list --json` 判断是否有 active 且覆盖本周的计划。
3. 有 → `study-coach` 跑 `brief.mjs`、`科目.py list`、`复习调度.py due`、`错题重做.py due`。
4. 输出三件事，每件带验收；写回只发生在用户明确要求时。

## 数据流：一次“这道题怎么做”

1. 预设读 `工作台配置.json` 确认科目与教材。
2. `concept-tutor` 讲概念/推导；需要追问或拍题转 `socratic-tutor`。
3. 错题按主科目 `错题本.md` 的 7 列格式追加；写前征得同意。
4. 需要复习排期时，`复习调度.py add` / `错题重做.py tick`。

## 为什么用文件而不是数据库

- 可读、可迁移、可用 Git 版本化；
- 不锁定某个 App，换电脑直接复制；
- 脚本和 AI 都能读写，不需要额外服务；
- 代价是并发写要串行化：插件对科目、计划、笔记、错题写入都做了任务队列。
