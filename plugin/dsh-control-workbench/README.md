# dsh-control-workbench

> **项目定位：通用核心 + 可替换专业包 + 本地台账。**
>
> - **通用核心**：面向任意专业的统一学习工作台外壳——**今日驾驶舱**定今日焦点与主按钮，**白板导师**带一门课走完「摸底 → 路线 → 听课 → 讲一遍 → 练习复习」闭环；复习、错题、笔记、网课等通用流程与具体学科解耦。
> - **可替换专业包**：科目、知识地图、题库、考试阶段与专业课技能由专业包提供（内置 `control` 控制专业示例包），可替换为其他专业而不改通用核心。
> - **本地台账**：知识地图、错题本、复习/打卡记录、配置与笔记都是用户本机文件，归用户所有、可离线核查；模块本地数据不偷偷改写学习台账。
> - **同名与同类项目边界**：本项目与 `BottleNoko/dsh-study-workbench`、`DS Learn` 是名称相近但相互独立的项目。差异口径只讲本项目的架构取舍（通用核心与学科解耦、专业包可插拔、台账本地所有），不按功能数量或未经逐项核验的竞品内部实现做对标，不拼功能清单。

这是 DSH（DeepSeek Harness）的学习工作台插件包：把今日驾驶舱、白板导师、SRS 复习、错题与打卡、笔记/网课/题库/试卷、Vibe 微课、英语学习、沉浸主题与学习工具箱统一成一个插件，**15 个功能各有独立开关**，并与「学习工作台教练」预设、通用/专业包技能配合使用。

## 安装

环境要求：DSH Desktop `>= 0.2.2-rc.3`（桌面端至少启动过一次，存在 profile 目录）、Node.js 18+、Python 3.10+（仿真实验脚本另需 `numpy/scipy/matplotlib/control`，核心面板不依赖）。

- **npm 包安装**：包名 `dsh-control-workbench`。在 DSH 桌面「设置 → 插件/插件市场」搜索 `dsh-control-workbench` 安装或更新；也可按开源仓安装文档手动在 profile 中声明依赖与 `dsh.profile.bundles`：`https://github.com/shalockcurry-sketch/dsh-study-workbench/blob/main/docs/installation.md`。
- **从开源仓一键安装（推荐，含预设/技能/工作台模板）**：

  ```powershell
  git clone https://github.com/shalockcurry-sketch/dsh-study-workbench.git
  cd dsh-study-workbench
  node scripts/install.mjs                  # 通用模板
  node scripts/install.mjs --pack control   # 控制专业包（内置示例专业包）
  ```

  安装器会把插件以 Junction 链接到 profile 的 `node_modules/dsh-control-workbench`，登记预设与技能并写入工作台指针文件。装完**完全退出 DSH（窗口 + 托盘）再重开**，新建会话选「学习工作台教练」。
- **本机源码开发**：直接修改本包目录的 `lib/client.js` 或 `lib/index.js`，改完需重载/重启 DSH 插件生效。

## 功能地图

| 模块 | 核心能力 | 数据与边界说明 |
|---|---|---|
| 今日驾驶舱 | 首屏唯一焦点 + 主按钮、到期复习/错题队列、快速模式、学习证据、白板接力卡 | 统一读取 `today` 口径（`看板数据.py`），不硬编码考试天数 |
| 学习 / 知识点中心 | 知识点聚合资料、题库页内作答与错题写入确认 | 写错题本仅替换 `## 记录表` 第一条空行且保留撤销确认框 |
| 白板导师 | 摸底 → 路线 → 听课逐行板书/先猜后画/圈选问 → 动手可选 → 讲一遍原话批改 → 练习复习四页签（卡点回考/防忘/小抄/变式） | 最多 8 门课存 localStorage `board-tutor.v1`；`completedLessonIds` 为唯一学完口径；无模型返回 503 时如实报错并给离线示例/对话入口，不伪造 AI 板书 |
| 复习 / 打卡 | 四档 SRS、错题重做、按科目打卡、复习预测 | 复习台账写文件由 `05-工具` 脚本负责；「忘了」记 `again` 不记 `hard` |
| 资料 / 学习工具箱 | 导图、仿真、题库/计算/公式、笔记、试卷与解析；8 页签工具箱（手写批改、变式、模考、课堂捕获、语音复述、考研专项、打印/周报卡、回收站） | 手写图片无自动 OCR 需填识别文本；本机自测小测只作自测不计掌握度 |
| 计划 / 课表 / 一键配置 | 学期课表与考试倒数、8 步自适应一键配置、动态周计划 | 无启用计划时动态规划直接 SKIP；课程作业每周 ≥4h、周日 ≤2h 轻量、周六 ≥4h 休息硬约束 |
| 网课 | 本地 MP4 播放器（进度/节点/倍速/循环/连播/后台音频/字幕）、B 站分 P 本地导入与在线条目、AI 找课、章节要点 schema v5、自动识别例题、本地字幕生成 | 章节完整笔记只取自真实字幕/笔记/公开看点，无字幕明确「目录导学」不伪造知识点；导入笔记写新增篇不覆盖 |
| Vibe / 英语 / 建模 / 主题 | Vibe 微课与仿真（一阶/二阶/PID）、英语学习四页签、Blender 建模、16 套沉浸壁纸 | 英语与 Vibe 偏好仅存 localStorage；15 个开关关闭某功能即不加载对应技能流程 |

## 当前版本与最近一轮变更

- **当前版本说明**：开源仓与 npm 当前已发布版本为 **`1.14.0`**（对应本地插件源码 `v0.71.0`）；本地开发源码 `package.json` `version` 当前为 **`0.71.0`**。已按「同步到 GitHub」于 2026-12-31 完成升版、提交、推送、打 tag 与 npm 发布。
- **版本规则**：只在用户明确说「同步到 GitHub」时才升 `package.json` 版本、git 提交/推送或 npm 发布（发布走开源仓 tag 触发的 npm Trusted Publishing OIDC，不需要本地 token）。`description` 固定 ≤300 字（2–3 句）产品定位，版本日志只写 CHANGELOG。

**最近一轮变更（2026-12-31 证据层）**：
- 证据事件日志（JSONL 只追加）与旧模块双写/回填；掌握五级、四格证据、知识点时间线、用量全由事件重放派生；错题本改派生视图。
- 掌握五级与证据门槛；四处展示统一口径并保留旧口径对照；待确认知识点不计统计。
- 白板第 6 步掌握门：服务端确定性判分卡（零模型往返）或讲一遍结构化批改（可一键推翻写 corrected）；三级提示（看答案降级不计熟练）；跳过留痕不解锁；未核验内容不进证据。
- 对话报告回流（幂等/409/422 整份拒导）与画像透明（引用查看、撤回降推测、编辑、遗忘）；课节手动确认 completed / 取消 reopened。

**上一轮变更（2026-12-30 收口）**：
- **存储键注册表**：`lib/client.js` 建立 `CWB_STORAGE_REGISTRY`（53 个键/键族登记用途、数据分级 tier、是否入备份与清理策略）；偏好（20 项）与学习数据（25 项，含白板 `board-tutor.v1`）备份白名单全部由注册表派生；不备份的 8 个键（含缓存与 2 个历史裸键）逐项写明理由。自检新增 **8f** 守卫，源码出现未登记 `localStorage` 键直接报错 `✗`（默认自检也会拦截）。
- **白板入备份与单课学习包**：完整学习数据备份恢复可完整还原白板课程、板书、进度与卡点（含旧版无 checksum 兼容）；课程卡新增「导出学习包」，只含本课结构、已备板书、学习记录与本课防忘，逐层深白名单剥离夹带字段、防 `__proto__` 污染，id 冲突自动重映射全部引用，满 8 门时拒绝导入不丢旧课。存储面板新增白板占用、课程数/上限 8、配额风险与 4 条清理路径卡片，并可见/清理旧裸键 `bilingual`/`smart`（读取向后兼容、新写入只走规范前缀键）。
- **版本与叙事收口**：`package.json` `description` 由 9,476 字流水收敛为 96 字两句，原流水全文原样移入 [CHANGELOG.md](https://github.com/shalockcurry-sketch/dsh-study-workbench/blob/main/CHANGELOG.md)；自检新增 **8g** 守卫（长度、句数、版本 token 数与 package.json / 注册表 meta / README 首屏定位一致性）。
- 上一轮功能（2026-12-30 白板融合学习流）：六步主线统一、学法真实改变听课停顿节奏、完成口径收口到 `completedLessonIds`、四合一练习复习 Hub 与驾驶舱接力卡。
- 验证边界：沙盒自动化（单测、写盘注入守卫测试、Playwright 隔离浏览器 E2E）与 `selfcheck.mjs --full`（52 项）均已跑通；**尚未在真实 DSH 桌面客户端用真实模型逐项人工点验**。

## 开发与自检

- 自检脚本在工作台根目录 `05-工具/selfcheck.mjs`（在工作台根运行 `node 05-工具/selfcheck.mjs --full`；默认自检即包含 8f/8g 守卫，`--full` 额外检查 Python 科学栈与仿真导入）。
- 修改存储：任何新增 `localStorage` 键必须先在 `lib/client.js` 的 `CWB_STORAGE_REGISTRY` 段登记，再使用；备份白名单不要手写第二份清单。
- 历史更新日志与版本说明流水：同目录 [CHANGELOG.md](https://github.com/shalockcurry-sketch/dsh-study-workbench/blob/main/CHANGELOG.md)（含按月归档的原 README 全部历史章节与原 `description` 全文）。
- 开源仓与发版流水线：`https://github.com/shalockcurry-sketch/dsh-study-workbench`（CI 见 `.github/workflows/publish.yml` 与 `check.yml`）。