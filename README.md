<p align="center">
  <img src="assets/banner.svg" alt="DSH 学习工作台" width="100%">
</p>

<h1 align="center">DSH 学习工作台</h1>
<p align="center"><strong>DSH Study Workbench</strong> · 通用核心 + 可替换专业包：把任意专业的学习流程，做成一个可安装、可扩展、数据留在本地的桌面工作台。</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-5eead4.svg"></a>
  <img alt="DSH" src="https://img.shields.io/badge/DSH-%E2%89%A50.2.2--rc.3-8b7cff.svg">
  <img alt="Platform" src="https://img.shields.io/badge/platform-Windows-2563eb.svg">
  <img alt="Python" src="https://img.shields.io/badge/python-3.10%2B-fbbf24.svg">
  <img alt="Packs" src="https://img.shields.io/badge/major%20packs-generic%20%2B%20control-22c55e.svg">
</p>

> 这是一个 **DSH（DeepSeek Harness）插件 + 教练预设 + 通用工作台 + 专业包** 的组合项目，不是一个独立 App。
> 通用核心不预设专业；科目、错题本、导图目录、考试日期都从 `05-工具/工作台配置.json` 读取。控制专业是内置示例包，法学、机械、临床、计算机可以按同一套结构接入。

---

## 这次通用化改了什么

旧版是“测控→控制考研专用”：README、预设、技能、工作台目录和插件资源发现都写死了自动控制原理。

v1.0 做了四层拆分：

| 层 | 内容 | 是否专业相关 |
|---|---|---|
| 通用核心 | 一个统一学习工作台（总览 + 五个分支：学习看板 / 每日学习 / 学习资源 / 网课 / Vibe 学习）、悬浮会话浮窗、Claude / ChatGPT / DSH 三套界面风格、15 个开关、每日闭环、间隔复习、错题队列、笔记、网课、学习资源、Vibe 学习 | 否 |
| 工作台配置 | `05-工具/工作台配置.json`：专业、科目、错题本、导图目录、题库、考试阶段 | 每个工作台一份 |
| 通用技能 | `study-coach`、`concept-tutor`、`socratic-tutor`、`sim-lab`、`exam-roadmap`、`research-entry`、`major-pack-builder` | 否 |
| 专业包 | `packs/control/`：控制模板、7 个控制技能、旧版控制预设 | 是，可替换 |

插件包名 `dsh-control-workbench` 和 API 前缀 `/api/control-workbench/*` **保留不变**，作为旧安装的兼容层；新安装看到的产品名、面板标题、技能路由和默认模板都是通用的。

## 界面预览

### v1.14 · 证据层轮与收口

> 开源插件 v1.14.0（对应本地插件 v0.71.0）。本轮把「学会了没有」收口为单一可信答案：所有学习行为写成不可变证据事件（`05-工具/学习证据事件.jsonl` 只追加，纠错/撤回/推翻靠追加事件），旧模块双写并回填可还原历史，掌握五级、驾驶舱四格证据、知识点时间线、用量统计全部由事件重放派生，可一键重建；错题本改为事件派生视图，原记录只读对照。掌握五级（未学 → 接触 → 熟悉 → 熟练 → 掌握，≥7 天延迟 + 混合复证，稳定性先以「距上次成功天数 + 成功次数」近似，调度轮换 FSRS）配有证据门槛挡回与待确认知识点隔离，驾驶舱 / 知识地图 / 白板完成数 / 复习完成率统一口径，旧口径可在设置里切换对照。白板第 6 步按知识点类型走服务端确定性判分卡（答案不出服务端、判分不经模型往返、prompt 不含答案）或讲一遍结构化批改（覆盖点 / 缺失点 / 错误点 + 引文锚点，可一键推翻写更正事件），三级提示阶梯把 `hint_level` 写入事件，看过答案的作答降级不计入熟练硬证据；未过关不解锁下一节强提示，跳过留痕不解锁；无出处 AI 内容标「AI 生成·未核验」不进掌握证据。对话技能产出的学习结论以结构化报告文件回写 `05-工具/证据报告/` 由工作台预检导入（格式错整份拒导、重复导入幂等、同 reportId 内容冲突拒导），学习者画像每条结论挂证据引用，可查看、撤回支撑（自动降「推测」）、编辑、遗忘；课节完成由用户手动确认与取消。验证：本地 `selfcheck --full` ✓ 55 / ! 0 / ✗ 0，证据层单测 56/56，真实 Edge 隔离沙盒 E2E 13/13；真实 DSH 桌面宿主与真实模型输出仍待人工点验。

### v1.13 · 学习工具箱与效率收尾

> 开源插件 v1.13.0（对应本地插件 v0.70.0）。补齐第二份提示词中此前未实现的重型功能：学习资源新增 8 页签学习工具箱（手写批改、变式题、模考、课堂捕获、语音复述、考研专项、打印 / 周报卡、回收站）与 `study-ai` 文本 AI 通道（批改 / 变式 / 字幕翻译 / 周报与复述备课点评）；知识点中心支持页内做题、错题预览确认写入错题本并可撤销；Vibe 新增一阶 / 二阶 / PID 可拖参数仿真与 AI 备课评分；全局搜索扩展到知识点 / 工具 / 英语 / 错题；≤640px 新增手机最小版；网课新增章末小测、双语点句与智能倍速。手写图片不提供自动 OCR，模考 / 小测 / 页内练习使用真实题库或真实知识点原文，不伪造学习证据。

### v1.12 · 今日驾驶舱与效率改版

> 开源插件 v1.12.0（对应本地插件 v0.69.0）。总览改为「今日驾驶舱」：首屏只有今天最重要的一件事、唯一主按钮、到期复习 / 错题真实队列、低状态快速入口与四格学习证据；旧看板、看板娘和语录默认收起。一级导航收敛为「今日 / 学习 / 复习 / 资料 / 计划」，旧模块入口保留在「全部模块」下拉；「学习」进入按知识点聚合的知识点中心。学习流程支持极速 / 标准 / 深度三档、可跳过、以凌晨 04:00 为学习日边界自动顺延。设置分常用 / 高级，新增推荐配置与存储空间；学习备份带校验和、恢复差异预览与撤销。看板数据脚本统一今日目标、考试类型与命名、队列空态原因与学习证据口径。

### v1.11 · 沉浸学习 16 套本地动态壁纸与任务看板列出具体任务

> 本节预览与说明已同步自本地最新版工作台（2026-12-20 · 开源插件 v1.11.0，对应本地插件 v0.68.0 的 v74–v81 改动）：16 套动态壁纸资产与流式路由、任务看板具体任务、模块删除、课表节次时间可改、偏好备份与全局搜索、字体排版系统均已进入本仓库快照。

![当前任务看板 · DeepSeek 深海机舱](assets/screenshots/v1.11-taskboard-deepseek.png)

<p align="center"><em>当前任务看板（v1.11）：先列出可以直接执行的具体任务——课表日历待办与考试节点、今日学习、本周科目、到期复习、到期错题与薄弱点，也可以添加本机任务；计划、阶段与阶段重点等背景摘要折叠进每列底部的「摘要」。</em></p>

![16 套本地动态壁纸主题总览](assets/screenshots/v1.11-theme-contact-sheet.png)

| 海街晴日 · 像素风海边咖啡馆 | 水镜列车 · 紫霞云海与跨水列车 |
| --- | --- |
| ![海街晴日](assets/screenshots/v1.11-immersive-seaside-town.png) | ![水镜列车](assets/screenshots/v1.11-immersive-water-train.png) |

| 极光雪原 · 极光雪夜与山脊 | 雨夜霓虹 · 雨夜街口与霓虹 |
| --- | --- |
| ![极光雪原](assets/screenshots/v1.11-immersive-aurora-snow.png) | ![雨夜霓虹](assets/screenshots/v1.11-immersive-shinkai-rain.png) |

<p align="center"><img src="assets/screenshots/v1.11-immersive-water-train-mobile.png" alt="水镜列车 390px 移动端预览" width="300"></p>
<p align="center"><em>v1.11 静态预览：沉浸学习改用 16 套本地动态壁纸（原有 3 套静态 + 13 套动态主题各配一条 1280×720 / 24fps 无缝循环视频与首帧海报），主题色点换成各自的海报缩略图；壁纸就绪后整层淡入，视频失败退静态海报，两者都不可用或路由 404 时保留原 CSS 场景，弱网 9 秒超时降级，减少动效只加载海报；截图使用示意数据。</em></p>

### v1.10 · 全模块体验增强与统一 8 步自适应一键配置

> 本次版本不新增截图，界面布局延续下方 v1.9 预览；新增与调整的能力如下：

- **一键配置统一 8 步自适应向导**：合并表单与询问模式，内置考研 / 期末 / 证书 / 自学 / 自定义五套目标蓝图；选定目标后第 1 步切换专属追问与选项，第 2–7 步按目标联动推荐科目、节奏、阶段、资源、网课与模块，第 8 步生成「目标需求理解卡」并一次性写入；支持网课分类、批量网址导入、资源默认视图与 3 张起步便签。
- **当前任务看板**：总览页新增「待开始 / 进行中 / 已完成」三列，自动派生今日学习目标、到期复习、到期错题、薄弱点与阶段重点，支持手工任务增删改、列间移动与跨模块直达。
- **学习资源与 Vibe 导入编辑**：学习资源六个视图、Vibe 微课均支持导入 / 新建、自定义分类 / 标题 / 章节 / 标签、编辑内置项与恢复默认（本机保存，不改磁盘原文件）。
- **三风格数据舱与滚动兜底**：赛博数据舱随 Claude / ChatGPT / DeepSeek 切换配色；各模块新增相关模块直达条，补齐所有分支主滚动、资源 / Vibe 弹窗、任务看板列与窄屏单列的滚动兜底。
- **偏好备份**：设置中心新增「偏好备份」分类，可把本机界面、阅读、资源、网课与沉浸偏好导出为 JSON 并预览恢复，不包含任何学习台账。

### v1.9 · 一键配置：六步把工作台配好

| Claude · 暖纸手帐 | ChatGPT · 极简终端 | DeepSeek · 深海机舱 |
| --- | --- | --- |
| ![Claude 一键配置](assets/screenshots/v1.9-quicksetup-claude.png) | ![ChatGPT 一键配置](assets/screenshots/v1.9-quicksetup-chatgpt.png) | ![DeepSeek 一键配置](assets/screenshots/v1.9-quicksetup-deepseek.png) |

| 写入完成回执 | 390px 移动端 |
| --- | --- |
| ![一键配置完成](assets/screenshots/v1.9-quicksetup-done.png) | ![移动端一键配置](assets/screenshots/v1.9-quicksetup-mobile.png) |

<p align="center"><em>v1.9 静态预览：学习目标 → 学什么 → 时间节奏 → 阶段规划 → 模块任务 → 确认写入六步；写入后回执列出周容量、考试倒计时与写入文件数，窄屏改为底部弹层；截图使用示意数据。</em></p>

### v1.8 · 沉浸学习 16 套主题精修与交互健壮性

![16 套沉浸主题总览](assets/screenshots/v1.8-theme-contact-sheet.png)

| 海街晴日 · 街屋与光束收进空域 | 水镜列车 · 列车避让控件与倒影 |
| --- | --- |
| ![海街晴日](assets/screenshots/v1.8-immersive-seaside-town.png) | ![水镜列车](assets/screenshots/v1.8-immersive-water-train.png) |

| 极光雪原 · 流动极光帘幕 | 雨夜霓虹 · 柔化霓虹与湿路倒影 |
| --- | --- |
| ![极光雪原](assets/screenshots/v1.8-immersive-aurora-snow.png) | ![雨夜霓虹](assets/screenshots/v1.8-immersive-shinkai-rain.png) |

<p align="center"><img src="assets/screenshots/v1.8-immersive-water-train-mobile.png" alt="水镜列车 390px 移动端预览" width="300"></p>
<p align="center"><em>v1.8 静态预览：16 套沉浸主题（3 套静态 + 13 套动态）统一补齐场景层次，避让信息卡与控件，并适配 390px 移动端与减少动效；截图使用示意数据。</em></p>

### v1.7 · 三风格看板娘语录与学期课表日历

| Claude · 暖纸手帐 | ChatGPT · 极简终端 | DeepSeek · 深海机舱 |
| --- | --- | --- |
| ![Claude 看板娘语录](assets/screenshots/v1.7-home-claude.png) | ![ChatGPT 看板娘语录](assets/screenshots/v1.7-home-chatgpt.png) | ![DeepSeek 看板娘语录](assets/screenshots/v1.7-home-deepseek.png) |

| Claude · 课表日历 | ChatGPT · 课表日历 | DeepSeek · 课表日历 |
| --- | --- | --- |
| ![Claude 课表日历](assets/screenshots/v1.7-schedule-claude.png) | ![ChatGPT 课表日历](assets/screenshots/v1.7-schedule-chatgpt.png) | ![DeepSeek 课表日历](assets/screenshots/v1.7-schedule-deepseek.png) |

![选定考试日的考试倒数与议程](assets/screenshots/v1.7-schedule-exam.png)

<p align="center"><em>v1.7 静态预览：三风格看板娘语录轮换、学期周课表、今日课程、考试倒数、整月日历与当日议程；截图使用示意数据。</em></p>

### v1.6 · 三风格总览与便签墙

| Claude · 暖纸手帐 | ChatGPT · 极简终端 | DeepSeek · 深海机舱 |
| --- | --- | --- |
| ![Claude 总览](assets/screenshots/v1.6-home-claude.png) | ![ChatGPT 总览](assets/screenshots/v1.6-home-chatgpt.png) | ![DeepSeek 总览](assets/screenshots/v1.6-home-deepseek.png) |

![学习便签墙](assets/screenshots/v1.6-sticky-wall.png)

<p align="center"><em>v1.6 静态预览：四卡堆叠小看板（当前为便签速记）、今日快照、胶囊小卡片合集与便签墙；截图使用示意数据。</em></p>

### 早期面板与主题

| 学习计划与自动规划开关 | 沉浸学习 · 星河夜航 |
| --- | --- |
| ![学习计划](assets/screenshots/study-plan-switch.png) | ![沉浸学习](assets/screenshots/immersive-starry.png) |

<p align="center"><em>截图来自控制专业包，用来展示面板与主题；通用模板的布局相同，内容由你的配置决定。</em></p>

![主题拼图](assets/screenshots/theme-contact-sheet.jpg)

## 核心能力

### 1. 统一学习工作台（五分支 + 课表日历 + 悬浮会话浮窗）

右侧栏只注册一个「学习工作台」入口，顶部常驻「⌂ 总览」+ 五个分支标签（学习看板 / 每日学习 / 学习资源 / 网课 / Vibe 学习）与独立的「课表日历」页签；`Alt+1–5` 切分支、`Alt+0` 回总览。总览页把学习看板做成主入口大卡，其余四个分支 2×2 排列，支持「↪ 继续上次」与「⧉ 独立打开」；分支懒加载并保活，独立窗口可全屏只显示当前分支。

- **学习看板**：打卡连续天数、今日时长、到期复习（长期/冲刺）、到期错题、12 周热力图、科目配额、笔记汇总、赛博数据舱（SVG 进度环 / 分段环图 / 柱状图）、AI 家教。
- **学习资源**：按 `workbench.subjects[].mindmap_dirs` 扫描思维导图，按科目分组；题库、计算题、公式卡和可选的驾驶舱都按存在与否显示；导图支持三视图、沉浸预览、结构大纲、闪卡自测，题库支持在线作答与键盘操作。
- **网课**：本地视频/链接、分类、进度、重点节点、倍速、循环、连播、字幕、后台音频、播放列表与收藏筛选。
- **Vibe 学习**：`05-工具/可视化课程/*.json` 的微课，逐步展示概念与检查点，支持筛选、键盘导航与复述检查。
- **悬浮会话浮窗（v1.2）**：工作台右下角常驻可拖动的「会话浮窗」，不占布局高度、不挤压看板内容。标题与状态实时对应当前打开的会话；按住头部可拖动并记住位置，双击头部或点复位回到右下角；可收起为悬浮球并再次展开（`Esc` 收起），开合与位置均本机记忆；支持 4 个快捷提问、带入主输入框草稿、自动增高输入框、字数统计与发送提示；`Enter` 发送、`Shift+Enter` 换行，发送复用 DSH 官方会话输入管线（`setDraft` + `submit("queue", "click")`），不新建会话、不伪造记录。
- **总览页信息架构（v1.6）**：头部下方新增「今日快照」（今日专注 / 连续打卡 / 到期复习 / 到期错题四格指标、阶段进度、距初试天数与下一步建议，支持自动刷新与离线旧数据标注）、「胶囊小卡片合集」（12 枚带实时徽标的快捷入口，支持方向键漫游与直达区块 / 资源分类定位）、四卡轮播「堆叠小看板」（今日简报 / 便签速记 / 阶段罗盘 / 本周节奏，4800ms 自动轮播，悬停、输入或打开便签墙时暂停）以及持久化「便签墙」（5 色便签、待办 / 已完成筛选、置顶、完成、行内编辑、删除与清除已完成二段确认，服务端存于 `05-工具/工作台便签.json`）；学习资源同步扩展为六分类：知识地图 / 仿真实验 / 题库自测 / 计算题 / 公式卡片 / 学习工具。
- **看板娘语录（v1.7）**：三风格看板娘每天自动展示一句符合人设的语录，并可点「换一句」轮换；Claude 为暖纸手帐引文卡（「专注一刻钟，再抬头时，你已经比刚才更懂它。」），ChatGPT 为黑白终端命令行（「复盘不是重来，是为下一次减少偏差。」），DeepSeek 为深海声呐通讯卡，三套排版与装饰各自独立。
- **课表日历（v1.7）**：总览旁新增独立页签，包含「今日课程」（按星期与单双周筛选，显示时间、地点、教师与备注）、「考试倒数」（按日期显示距考试天数、考试时间与范围提醒）、「学期课表」（周一至周日 × 1–12 节，支持周次前后翻页、回到本周、冬季 / 夏季作息切换、点击空白格或课程块添加编辑、二段确认删除，标记当前时间与「今天」）与「日历待办」（整月日历、考试 / 待办 / 备注 / 日程图例、当日议程、待办勾选完成、事项添加编辑与二段确认删除）；顶部可打开「学期设置」调整学期名称与起止日期；数据通过 `/api/control-workbench/schedule-calendar` 持久化到 `05-工具/课表日历.json`（首次无文件时展示内置 6 门课程 + 7 条日程示例，可一键清空示例或载入示例，原子写入与损坏文件保护）。
- **v1.7.1 健壮性修复**：课表周次按开学日期所在周的周一对齐（修复非周一开学时周次与网格错位、单双周与今日课程误判），学期上限统一 30 周且名称限 40 字；拒绝「单双周与周次范围不匹配」的课程并在新增后跳到首个实际开课周；仅「待办」可勾选完成，考试倒数不会再被隐藏；弹窗打开时屏蔽 `Alt` 快捷键、防重复打开、`Esc` 捕获阶段处理、清空示例确认自动复位；月历跨月事项圆点与无障碍标签同步；服务端限制 GET/POST、原子写失败清理临时文件、`load_demo` 按缺失条目计入上限；同步修复插件市场更新监视脚本并清理构建残留。
- **沉浸学习 16 套主题精修（v1.8）**：3 套静态（夜航书桌 / 奶油纸感 / 雾蓝清晨）与 13 套动态主题逐一补齐远景、天气与氛围层次——夜航书桌月亮与暖星、奶油纸感暖阳与撕纸毛边、雾蓝清晨远山雾带、晨雾森林光束飞鸟、樱花晴空花雾、动漫晚霞云隙光、海边黄昏落日入海、星河夜航星云流星、晴空列车远景小列车、雨夜霓虹柔化光斑与湿路倒影、夏云原野草甸野花、风之丘归鸟草籽、海街晴日街屋左下重排、水镜列车两节编组避让控件、极光雪原流动极光帘幕、麦浪黄昏暖色浮尘；重排太阳 / 月亮 / 街屋 / 列车位置，避免被信息卡与专注环遮挡。
- **沉浸学习交互与健壮性（v1.8）**：修复静态主题开启自动轮换不立即切换、考试倒数空值误判为 0 / NaN、全屏退出误监听、空闲隐藏导致首次点击丢失与空格误触按钮；新增对话框焦点陷阱与焦点恢复、专注完成提示与防重复结束、切主题重播场景过渡；补齐 `aria` 状态、主题名悬停提示、移动端顶栏主题名、活动主题自动滚入与 390 / 1024 响应式布局；`prefers-reduced-motion` 下真正禁用全部场景动画与过渡，并修复开源版导图分组变量在声明前引用导致的运行时错误。
- **沉浸学习 16 套本地动态壁纸（v1.11 · 本地版 v75）**：16 套主题改用本地壁纸资产——每条 1280×720 / 24fps / H.264 / 无音轨 / 首尾 1 秒交叉淡化无缝循环的 mp4 与一张首帧 jpg 海报，由 `GET /api/control-workbench/immersive-wallpaper?theme=<id>&kind=video|poster` 提供（ETag / 304、Range / 206、`cache-control: public, max-age=86400`）；客户端新增壁纸层 `cwb-imm-wallpaper` 与 `wallState`（loading / ready / still / failed），海报解码或视频起播后才加 `is-wallpaper` 淡入并隐藏原 CSS 场景；视频失败退静态海报，两者都不可用或路由 404 时全程保留原 CSS 场景，弱网 9 秒超时降级海报，`visibilitychange` 切后台暂停、回前台续播，`prefers-reduced-motion` 只加载静态海报；按浅色 / 深色底为 16 套主题分别配置 `--imm-veil-rgb` 柔光遮罩，主题色点改用对应海报缩略图。
- **当前任务看板列出具体任务（v1.11 · 本地版 v77）**：学习看板分支的「当前任务看板」由三列元信息摘要改为先列具体可执行任务——① 课表日历待办与考试节点（标「已过期 / 今日到期 / N 天后」，考试独立「考试节点」标签，直达对应日期）② 今日学习（以一键配置 `dailyMinutes` 为目标，点名主攻科目）③ 本周科目（按每周时长配额显示已学 / 配额 / 百分比）④ 到期复习与到期错题逐条列出 ⑤ 薄弱点（真实章节、状态与行动入口），并支持添加本机任务；计划、目标、阶段、阶段重点等背景卡折叠进每列底部 `<details class="cwb-taskboard-meta">`（默认折叠，列头显示「N 项 · 摘要 M」），顶部「进行中的计划与目标」保持不变；`calendar_todos` 由服务端只读汇总 `课表日历.json` 下发，不写任何用户文件。
- **模块删除与自我调整（v1.11 · 本地版 v78–v79）**：笔记阅读器 / 每日学习可删除 `06-笔记` 内自定义 Markdown 笔记（内置学习文档与 README 受保护；通用模板 `workbench/05-工具/笔记.py` 同步新增 `delete --id` 子命令）；详解输出支持删除（仅限 `06-笔记/详解` 内文件并拦截目录穿越）；网课删除本地视频时同时删除 `06-笔记/网课` 内视频文件与关联 `.srt/.vtt` 字幕（返回 `file_deleted / removed_files`），在线链接只移除记录；学习计划删除先暂停、再删除，失败自动恢复 `active`；任务看板支持清空本机任务并二段确认。
- **课表节次时间可修改（v1.11 · 本地版 v78）**：`/api/control-workbench/schedule-calendar` 新增 `update_periods` / `reset_periods`，冬季 / 夏季作息各 12 节均可逐节修改起止时间，校验 `HH:MM` 格式与先后顺序并支持按学期恢复默认；课表网格、今日课程与时间标记统一读取自定义节次。
- **偏好备份与全局搜索增强（v1.11 · 本地版 v80）**：设置中心可将本机界面 / 阅读 / 资源 / 网课 / 沉浸偏好导出为 JSON 并预览恢复（不包含学习台账）；全局 `Ctrl/⌘ + K` 搜索覆盖课表与日历事项，可直接跳到对应日期。
- **字体与排版系统（v1.11 · 本地版 v81）**：五组字体令牌统一全站无衬线 / 标题 / 书卷宋体 / 等宽字体；设置中心「阅读文字」新增全站字体（跟随风格 / 现代黑体 / 书卷宋体）与阅读行距（1.72 / 1.88 / 2.04）并带实时排版预览；所有浮层同步字体，Markdown 开启字距调整、标点悬挂、标题与正文平衡换行及等宽数字，小字对比度同步提升。
- **三套界面风格 + 分类设置中心（v1.4–v1.7）**：Claude（暖纸手帐）、ChatGPT（极简终端）、DeepSeek（深海机舱）各自配备原创 Q 版动态看板娘与专属视觉元素——向日葵少女「小页」、霜白龙翼少女「小简」、深海鲸尾女仆「小汐」（内嵌全身 WebP 与头像，看板娘悬浮轻摆、地面投影、光晕与台词气泡呼吸）；按月份自动切换季节天气氛围（春·花信 / 夏·晴光 / 秋·金风 / 冬·细雪）；三套四边呼吸灯带 + 内缘氛围光支持亮度 0–100% 实时调节、呼吸 / 流光 / 静态三档动态与卡片悬浮光；顶栏「⚙ 设置」与分支头部入口打开分类设置弹窗（外观风格 / 布局模块 / 灯光特效 / 阅读文字 / 组件浮窗），可切换三风格与「详细版 / 简洁版」显示模式（简洁版隐藏看板娘、水印与装饰并简化边框阴影，灯光默认低亮静态），调整版心宽度（标准 / 宽屏 / 铺满）、界面密度、看板娘左右位置、阅读字号与阅读字体，并独立开关看板娘卡片、快捷操作栏、堆叠小看板、背景装饰、界面动效、卡片悬浮光与会话浮窗；设置弹窗按三风格分别设计，窄屏自动转为横向分类条与单列滚动。
- **一键配置（v1.9）**：总览 Hero 与设置中心「学习配置」新增入口，六步问答把工作台一次配好——① 学习目标（考研 / 期末 / 证书 / 自学，决定阶段命名）② 学什么（16 个常用科目点选或自定义，可调每周时长与主科目）③ 时间节奏（考试日或「还没定日期」、每天投入 15 分钟–12 小时、周日 / 双休 / 不休息）④ 阶段规划（2–4 段，从考试日倒推，末段收在考试当天）⑤ 模块任务（总览 / 每日计划 / 课表日历 / 学习资源 / 便签墙 / 沉浸学习六个模块与学习模式、默认专注时长）⑥ 确认写入（逐项预览将写入的文件，一次写入）；写入后回执列出每周容量、考试倒计时与文件数，并把摘要回填到本机偏好。支持草稿续填、`Esc` 关闭、键盘可达与窄屏底部弹层，三风格各有独立配色。
- **统一 8 步自适应一键配置（v1.10）**：不再区分表单与询问模式，五套目标蓝图（考研 / 期末 / 证书 / 自学 / 自定义）驱动专属问题、痛点排序、期望结果与后续每一步推荐；新增目标需求理解卡、目标答案 `targetAnswers` 持久化、网课分类与批量网址导入、资源视图推荐与偏好备份；服务端继续使用 `/api/control-workbench/quick-setup`，旧草稿自动兼容。
- **学习设置**：15 个功能开关，技能型是硬开关（目录搬移），行为型是软开关（人设遵守）。

### 2. 通用技能（7 个内置 + Blender 可选）

| 技能 | 做什么 |
|---|---|
| `study-coach` | 每日/每周闭环、计划闸门、复习调度、抽测、周复盘 |
| `concept-tutor` | 按科目讲解概念、推导、例题与作业批改 |
| `socratic-tutor` | 追问、主动提问、掌握诊断、拍题找第一处错 |
| `sim-lab` | Python/数值仿真、数据处理、出图与数量级核对 |
| `exam-roadmap` | 考研/法考/医师/CPA/四六级等考试规划、择校、真题、复试 |
| `research-entry` | 文献检索、论文精读、复现、联系导师 |
| `major-pack-builder` | 把任意专业接进工作台，生成专业包 |
| `blender-modeling` | 三维建模（由 DSH 的 Blender 插件提供，可选） |

控制包另有 7 个专用技能（`auto-control-theory`、`control-sim-lab`、`measurement-signal-foundation`、`control-kaoyan-roadmap`、`control-research-entry`、`control-study-coach`、`control-socratic-tutor`），只在安装控制包时加入。

### 3. 工作台模板

通用模板包含：

- `00-规划`：总规划、动态周计划；
- `01-专业课`：知识地图、错题本、思维导图；
- `02-仿真实验`：Python 脚本与输出图；
- `03-基础课`：数学/物理/计算机等支撑课；
- `04-科研`：阅读清单、论文笔记；
- `05-工具`：配置、台账、脚本、题库、网课库；
- `06-笔记`：自己的 Markdown 与网课视频；
- `07-建模`：三维示例。

控制包则保留 `01-自动控制原理`、`02-仿真实验`、`03-测控基础`、40 题题库、12 道计算题、16 组导图和驾驶舱。

## 目录结构

```text
dsh-study-workbench/
├─ plugin/dsh-control-workbench/   # DSH 插件（包名保留兼容）
│  ├─ lib/index.js                 # 服务端：台账/资源/配置/路由
│  ├─ lib/client.js                # 客户端：统一学习工作台、悬浮会话浮窗、三风格与设置页
│  └─ cordis.patch.yml             # 15 个功能开关
├─ preset/
│  └─ study-workbench/             # 通用「学习工作台教练」预设
├─ skills/                         # 7 个内置通用技能（Blender 技能可选）
├─ workbench/                      # 通用工作台模板
├─ packs/
│  ├─ README.md                    # 专业包约定
│  └─ control/                     # 控制专业示例包
│     ├─ pack.json
│     ├─ workbench/
│     ├─ skills/                   # 7 个控制技能
│     └─ preset/                   # 旧版控制教练预设
├─ scripts/
│  ├─ install.mjs                  # 安装器，支持 --pack
│  ├─ new-major.mjs                # 生成专业包骨架
│  └─ check.mjs                    # 仓库体检
├─ docs/
└─ assets/
```

## 快速开始

### 前置条件

- Windows 10/11（其他平台可手动安装，脚本默认按 Windows 路径写）；
- DSH Desktop `>= 0.2.2-rc.3`，至少启动过一次，存在 `%USERPROFILE%\.dsh\profiles\desktop`；
- Python 3.10+，`python` 或 `py -3` 可用；
- Node.js 18+（安装器与 `brief.mjs` 需要）。

### 一键安装（通用模板）

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-study-workbench.git
cd dsh-study-workbench
node scripts/install.mjs
```

默认安装到 `%USERPROFILE%\study-workbench`，并写入：

- 插件链接：`%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-control-workbench`
- 工作台指针：`%USERPROFILE%\.dsh\study-workbench-root.txt`（同时双写旧指针 `control-workbench-root.txt`）
- 通用预设：`%USERPROFILE%\.dsh\.agent-presets\study-workbench`

完全退出 DSH（窗口 + 托盘）再重开，新建会话选「学习工作台教练」。

### 安装控制专业包

```powershell
node scripts/install.mjs --pack control
```

默认安装到 `%USERPROFILE%\study-workbench-control`，包含控制模板、7 个控制技能和控制版预设。想装到已有目录：

```powershell
node scripts/install.mjs --pack control --root "$env:USERPROFILE\study-workbench-control"
```

目标目录已存在时安装器**不会覆盖**；要覆盖先备份，再加 `--force-workbench`。

### 生成自己的专业包

```powershell
node scripts/new-major.mjs 法学
node scripts/new-major.mjs 机械 --id mech --dir 01-机械设计
node scripts/install.mjs --pack mech
```

生成后改 `packs/<id>/workbench/05-工具/工作台配置.json`、知识地图和错题本，再安装。

### 常用参数

```powershell
node scripts/install.mjs --list-packs
node scripts/install.mjs --skip-plugin --skip-preset   # 只铺工作台
node scripts/install.mjs --skip-skills                # 不装技能
node scripts/install.mjs --dsh-home "D:\dsh" --profile desktop
```

## 工作台配置（关键）

`05-工具/工作台配置.json` 是通用化的核心。最小示例：

```json
{
  "version": 1,
  "name": "DSH 学习工作台",
  "major": "法学",
  "exam": { "name": "法考", "date": "2027-09-19", "phases": [] },
  "subjects": [
    {
      "id": "major",
      "name": "民法学",
      "dir": "01-民法学",
      "wrong_book": "01-民法学/错题本.md",
      "mindmap_dirs": ["01-民法学/思维导图"],
      "question_bank": "05-工具/题库.md",
      "calc_bank": "05-工具/计算题.md"
    }
  ],
  "note_subjects": ["未分类", "民法学", "刑法学", "理论法", "英语", "规划", "复盘"]
}
```

读取规则：

- 插件、`brief.mjs`、`笔记.py`、`错题重做.py`、`薄弱点.py`、`动态规划.py`、`看板数据.py` 都优先读这份配置；
- 没有这份文件时，旧版控制工作台回退到 `01-自动控制原理/错题本.md`，保证旧安装能打开；
- 修改配置后重启 DSH 或点面板「刷新」。

## 常用命令

```powershell
# 每天的顺序：简报 → 科目 → 到期复习 → 到期错题 → 打卡
node 05-工具\brief.mjs
python 05-工具\科目.py list
python 05-工具\复习调度.py due
python 05-工具\错题重做.py due
python 05-工具\打卡.py done --subject "专业课" --min 45 --tasks 3

# 生成看板数据 / 笔记索引
python 05-工具\看板数据.py --out 05-工具\看板数据.json
python 05-工具\笔记.py build

# 专业包体检 / 仓库体检
node scripts/check.mjs
```

## 设计原则

- **本地优先**：台账是 Markdown / CSV / JSON，随时可读、可迁移；不上传个人学习数据。
- **配置驱动**：科目、错题本、导图目录不写死在代码里。
- **专业包隔离**：通用核心不包含控制叙事；控制内容整体放在 `packs/control/`。
- **旧版兼容**：包名、路由、旧指针文件、旧控制路径都保留回退。
- **不覆盖用户数据**：安装器只补齐缺失文件；`--force-workbench` 会先备份。
- **可验收**：每个计划动作带“怎么算过”，不追求看起来完整。

## 适用边界

- 这是学习流程工具，不是学校教务系统，也不替代课程平台。
- 考试政策、招生人数、分数线、报名时间以官方当年通知/招生目录为准。
- 医学、法律、金融等高风险内容只做学习解释，不提供诊断、法律意见或投资建议。
- 三维建模依赖 Blender 与 DSH 的 `blender-modeling` 技能；没装不影响其他功能。

## 从旧版迁移

1. 旧版工作台不用动：插件仍能读 `01-自动控制原理` 和旧指针。
2. 想把旧工作台变成通用版：在 `05-工具/工作台配置.json` 里把 `subjects` 指向现有目录，即可保留所有台账。
3. 想换专业：用 `new-major.mjs` 生成新包，不要直接删旧目录。
4. 旧版控制教练预设仍在 `packs/control/preset/control-study-workbench/`，但新安装默认用通用预设。

## 文档

- [安装与专业包](docs/installation.md)
- [架构与配置](docs/architecture.md)
- [面板说明](docs/panels.md)
- [工作流](docs/workflows.md)
- [隐私与数据](docs/privacy.md)
- [截图与素材](docs/screenshots.md)

## 贡献

欢迎提交专业包、通用技能改进和文档修正。提交前至少跑：

```powershell
node scripts/check.mjs
```

专业包请附 `pack.json`、最小工作台模板和一条验证命令；不要提交个人笔记、账号信息或本机绝对路径。

## License

MIT。见 [LICENSE](LICENSE)。

## 致谢

感谢 DSH 社区的面板、技能与预设机制；感谢早期控制学习工作台的使用反馈，它是这次通用化的起点。
