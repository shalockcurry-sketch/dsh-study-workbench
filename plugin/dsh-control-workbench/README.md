# dsh-control-workbench

控制学习工作台的 DSH 插件。它把「测控 → 控制考研」的学习流程收进 DSH 右侧栏，并提供设置页里的 15 个功能开关。

> 这是 `dsh-control-study-workbench` 仓库的一部分。完整安装、截图与工作流见[仓库根 README](https://github.com/shalockcurry-sketch/dsh-control-study-workbench)。

## 功能

- **设置页「控制设置」**：15 个开关（8 个技能 + 7 个行为），支持全局与会话级覆盖；
- **右侧栏五个标签**：
  - 控制学习：打卡、到期复习、科目配额、错题队列、学习计划卡；
  - 每日学习：按日期看笔记、学习分钟、阶段进度；
  - 学习资源：知识地图、三种视图、搜索、收藏、掌握标记、自测闪卡；
  - 网课：本地视频库、断点续播、节点、倍速、连播、字幕、后台音频、视频笔记；
  - Vibe 学习：可视化微课、逐步配图、划词追问、复述检查；
- **REST 路由**：看板、模式、科目、计划、台账、详解、微课、网课；
- **本地优先**：只读写工作台目录，不上传台账。

## 工作台路径

插件按以下顺序解析工作台根目录：

1. 环境变量 `CONTROL_WORKBENCH_ROOT`；
2. `$DSH_HOME/control-workbench-root.txt` 的第一行；
3. `~/study-workbench`。

安装器会自动写第 2 项。手动安装时也可以直接设置环境变量：

```powershell
$env:CONTROL_WORKBENCH_ROOT = "$env:USERPROFILE\study-workbench"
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
4. 重启 DSH。

本插件不注入 DSH 服务，只做文件级副作用；加载失败不会阻断宿主启动。

## 目录

```text
lib/index.js   服务端：路径解析、文件读写、Python 调用、REST 路由
lib/client.js  客户端：设置分区、右侧栏五个面板、沉浸学习
cordis.patch.yml  15 个开关默认值与 bundle 声明
```

## 依赖

- DSH `>= 0.2.2-rc.3`；
- Node.js 18+；
- React 18（由 DSH 提供，peer dependency）；
- 工作台脚本需要 Python 3.10+。

## License

MIT
