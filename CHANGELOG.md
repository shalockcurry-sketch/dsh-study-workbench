# Changelog

## 1.0.1 — 收尾对齐

- 仓库改名为 `dsh-study-workbench`（旧地址由 GitHub 自动跳转），README、英文 README、安装/贡献文档与 `package.json` 的 clone、homepage、issues 链接同步更新。
- `packs/control` 的专用预设对齐 v1.0.0 约定：`measurement` → `pack`、`CONTROL_WORKBENCH_ROOT` → `STUDY_WORKBENCH_ROOT`（旧名仍兼容）、右侧栏「控制学习」→「学习」、插件版本号改为 1.0.0；`preset.yml` 说明同步。
- 控制包工作台脚本 `toggle_workbench.mjs` / `workspace_auto.mjs` / `插件开关.yaml` 的开关 id 与状态文件 `format` 统一为通用版（`pack`、`study-workbench-switches`、`cockpit` 标签「看板数据与诊断」），避免插件读不到开关。
- `packs/README.md` 说明控制包预设与通用插件的关系。
- `scripts/install.mjs` 支持 `--help` / `-h`：以前传未知参数（例如 `--help`）会直接执行安装，现在只打印用法与「会改写什么」。安装器仍然需要 profile 已存在（`DSH_HOME/profiles/<name>/package.json` 与 `cordis.patch.yml`）。

## 1.0.0 — 通用学习工作台

- 产品层从“测控 → 控制考研专用”改为“通用核心 + 可替换专业包”；科目、错题本、知识地图、导图目录、题库和考试阶段全部由 `05-工具/工作台配置.json` 驱动。
- 通用模板改为 `01-专业课` / `03-基础课`，控制内容整体下沉到 `packs/control/`，保留为可安装的示例包。
- 插件新增 `readWorkbenchConfig()`、`primarySubject()`、`wrongBookId()`、`explainSourceFiles()`；资源发现不再写死自动控制原理目录。
- 8 个技能开关改为通用路由：`study-coach`、`concept-tutor`、`socratic-tutor`、`sim-lab`、`blender-modeling`、`major-pack-builder`、`exam-roadmap`、`research-entry`；`measurement` 开关改为 `pack`。
- 新增 7 个通用技能、通用「学习工作台教练」预设，以及 `scripts/new-major.mjs` 专业包脚手架。
- 安装器支持 `--pack <id>`、`--list-packs`、`--root`、`--skip-workbench`、`--force-workbench` 等参数；默认安装通用模板，控制包单独安装。
- 兼容旧安装：插件包名 `dsh-control-workbench`、插件 id `control-workbench`、API 前缀 `/api/control-workbench/*` 和旧环境变量/指针文件继续保留。
- 通用模板移除控制专用驾驶舱、题库、导图生成物和悬浮看板文案；悬浮看板改为通用「学习看板」，无考试日期时显示「未设置」。
- README、英文 README、架构/安装/面板/流程/隐私/截图文档与横幅全部改为通用语境。

## 0.21.1 — 首个公开版本

- 打包插件、教练预设、7 个学习技能与工作台模板；
- 插件路径可移植化：`CONTROL_WORKBENCH_ROOT` → `$DSH_HOME/control-workbench-root.txt` → `~/study-workbench`；
- 新增 `scripts/install.mjs`：复制工作台、链接插件、安装技能、声明预设；
- 新增 `scripts/check.mjs` 与 GitHub Actions 体检；
- 示例数据与个人台账分离：仓库只带模板、示例题、示例笔记和 5 秒示例视频；
- 学习计划卡加入真正的自动规划总开关：关闭只停自动排程，保留计划状态与分配；
- 星河夜航改为 74px 满月，并强制 `corner-shape: round`，抵消 DSH 全局 superellipse 圆角造成的方块月亮。

## 0.21.0

- 新增「海街晴日」「水镜列车」两套海边场景，主题总数 14 套、动态主题 11 套；
- 海街加入远港、商店街立面、红白遮阳棚、石铺与栏杆；
- 水镜列车加入车头、车厢连接、暖光车窗、湿地树岸、水面倒影与电线，并补充窄屏纵向构图。

## 0.20.0

- 四套新场景增加远景雾带、太阳光晕、飞鸟、草地/野花前景、雨幕、霓虹散景、湿地栏杆反光等层次；
- 加入全局暗角与胶片颗粒，提升画面质感。

## 0.19.0

- 沉浸学习新增「晴空列车」「雨夜霓虹」两套新海诚式场景与「夏云原野」「风之丘」两套宫崎骏式场景；
- 主题总数 12 套、动态主题 9 套；
- 专注时长新增 1–180 分钟自定义输入，预设 25/45/60 保留，自定义值本地记忆。

## 0.18.0

- 新增晨雾森林、樱花晴空、动漫晚霞、海边黄昏、星河夜航五套动态场景主题；
- 场景由纯 CSS 绘制，支持自动轮换、手动选择即暂停、自动/手动开关与本地偏好记忆。

## 0.17.0

- 沉浸看板改为 Study With Me 式三层信息布局；
- 电脑端左侧日期与阶段、中央时钟与大圆环倒计时、右侧今日专注与初试倒计时；
- 平板与窄窗口自动折成双列 / 单列；
- 新增夜航书桌、奶油纸感、雾蓝清晨三套低对比主题与 7 天学习柱状图。

## 0.16.0

- 控制学习新增「沉浸学习」全屏看板；
- 只保留时钟、专注倒计时、初试倒计时与今日统计；
- 支持空格开始/暂停、Esc 退出、空闲淡出和滚动呼吸壁纸。

## 0.15.0

- 知识地图新增「自测」闪卡；
- 由导图结构自动出卡，三档自评与本地间隔复习；
- 结构树显示节点掌握度，支持导出 Anki CSV。

## 0.14.0

- 知识地图新增沉浸查看、拖拽平移与滚轮缩放、Mermaid 结构大纲和源码查看。

## 0.13.0

- 新增「Vibe 学习」可视化微课标签页；
- 一次只讲一步、每步配图、划词追问、复述关键词检查与本地进度。

## 0.12.1

- 网课播放器支持自定义分类管理、进度条节点、倍速、自动连播、循环、后台音频播放与字幕；
- B 站分 P 课程可按系列导入与归类。

## 更早

- 插件整合为一个 bundle，提供 15 个功能开关与会话级覆盖；
- 建立控制学习工作台目录、知识地图、思维导图、题库、计算题、驾驶舱与诊断脚本；
- 7 个学习技能与「控制学习教练」预设成型；
- 增加详解工坊、科目长期/冲刺两套机制、动态规划与计划状态管理。
