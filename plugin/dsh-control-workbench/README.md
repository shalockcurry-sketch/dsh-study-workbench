# dsh-control-workbench

DSH 学习工作台通用版插件（包名保留 `dsh-control-workbench` 以兼容旧安装）。它把学习看板、每日学习、学习资源、网课与 Vibe 学习收进一个统一的右侧栏工作台，并提供设置页里的 15 个功能开关。

> 这是 `dsh-study-workbench` 仓库的一部分。完整安装、截图与工作流见[仓库根 README](https://github.com/shalockcurry-sketch/dsh-study-workbench)。

## 功能

- **设置页「学习设置」**：15 个开关（8 个技能 + 7 个行为），支持全局与会话级覆盖；
- **右侧栏单入口「学习工作台」**：
  - 顶部常驻「⌂ 总览」+ 五个分支标签（学习看板 / 每日学习 / 学习资源 / 网课 / Vibe 学习），`Alt+1–5` 切分支、`Alt+0` 回总览；
  - 总览页以「学习看板」为主入口大卡，其余四个分支 2×2 排列，支持「↪ 继续上次」和「⧉ 独立打开」；分支视图右上角「⧉ 独立」可进入全屏独立窗口；
  - 分支懒加载并保活，已打开分支的筛选、播放进度与笔记状态不会因切换丢失；
- **悬浮会话浮窗**：停靠在工作台右下角，不占布局高度、不挤压内容；标题与状态实时对应当前打开的会话，可拖动并记忆位置、双击或复位回右下角、收起为悬浮球并展开（`Esc`）；支持 4 个快捷提问、带入主输入框草稿、自动增高输入框、字数统计与发送提示，`Enter` 发送 / `Shift+Enter` 换行；消息通过 DSH 官方会话输入管线发送给当前会话，不新建会话、不伪造记录；
- **三套可切换界面风格 + 统一设置中心**：Claude「纸页手帐」（向日葵少女「小页」）、ChatGPT「极简终端」（霜白龙翼少女「小简」）、DSH「深海机舱」（深海鲸尾女仆「小汐」）各配原创 Q 版看板娘（全身 WebP 与头像内嵌，不依赖外部资源；v1.5 按参考图重设计并适配三风格看板娘卡与窄屏排版）；顶栏与分支头部「⚙ 设置」打开统一设置弹窗，集中管理三风格切换、「详细版 / 简洁版」显示模式（简洁版隐藏看板娘、水印与装饰并简化边框阴影）、阅读字号 / 界面密度 / 阅读字体，以及看板娘卡片、背景装饰、界面动效、会话浮窗开关；支持恢复默认与窄屏单列滚动；
- **学习闭环**：每日看板、阶段进度、打卡、到期复习、错题队列、学习计划与自动规划开关、AI 家教入口、详解工坊、赛博数据舱（SVG 进度环 / 分段环图 / 柱状图）；
- **学习资源 / 每日学习 / 网课 / Vibe 学习**：知识地图三视图与沉浸预览、闪卡自测、题库在线作答（键盘作答）、整月学习日历与日期直达、本地视频库与播放器（选集、倍速、字幕、笔记时间戳）、可视化微课与复述检查；
- **REST 路由**：看板、模式、科目、计划、台账、详解、微课、网课；
- **本地优先**：只读写工作台目录，不上传台账。

## 工作台路径

插件按以下顺序解析工作台根目录：

1. 环境变量 `STUDY_WORKBENCH_ROOT` / `CONTROL_WORKBENCH_ROOT`；
2. `$DSH_HOME/study-workbench-root.txt` / `$DSH_HOME/control-workbench-root.txt` 的第一行；
3. `~/study-workbench`。

安装器会自动写第 2 项。手动安装时也可以直接设置环境变量：

```powershell
$env:STUDY_WORKBENCH_ROOT = "$env:USERPROFILE\study-workbench"
```

## 安装

从仓库根目录运行：

```powershell
node scripts/install.mjs
```

手动安装：

1. 把本目录链接或复制到 `$DSH_HOME/profiles/desktop/node_modules/dsh-control-workbench`；
2. 在 profile 的 `package.json` 中增加依赖 `"dsh-control-workbench": "link:<本目录>"`；
3. 把 `dsh-control-workbench` 加入 `dsh.profile.bundles`；
4. 完全退出并重启 DSH。

本插件不注入 DSH 服务，只做文件级副作用；加载失败不会阻断宿主启动。

## 目录

```text
lib/index.js       服务端：路径解析、文件读写、Python 调用、REST 路由
lib/client.js      客户端：设置分区、统一学习工作台（五分支）、固定会话对话框、三套风格主题
cordis.patch.yml   15 个开关默认值与 bundle 声明
```

## 依赖

- DSH `>= 0.2.2-rc.3`；
- Node.js 18+；
- React 18（由 DSH 提供，peer dependency）；
- 工作台脚本需要 Python 3.10+。

## License

MIT