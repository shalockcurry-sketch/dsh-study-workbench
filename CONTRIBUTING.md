# 贡献指南

## 可以贡献什么

- 修复插件在 DSH 新版本上的兼容问题；
- 改进 7 个技能的提示词、流程与示例；
- 补充题目、公式卡片、仿真脚本或知识地图；
- 改进工作台脚本的可移植性（Linux/macOS、不同 Python 版本）；
- 修正文档、截图与错别字；
- 报告安全问题（请走私密渠道，见 [SECURITY.md](SECURITY.md)）。

## 不要提交什么

- 个人学习记录、打卡/复习/错题台账、学习档案；
- 真实姓名、学校、邮箱、手机号、token、cookie、API key；
- B 站课程视频、影视截图、第三方受版权保护的课程或素材；
- DSH 安装包、`_asar_out` 反编译产物、运行时转储；
- `node_modules/`、`__pycache__/`、`.bak`、日志文件。

提交前至少跑一次：

```powershell
node scripts/check.mjs
```

## 开发环境

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-control-study-workbench.git
cd dsh-control-study-workbench
node --version    # >= 18
python --version  # >= 3.10
node scripts/check.mjs
```

工作台脚本的默认根目录是仓库内 `workbench/`，也可以用 `STUDY_WORKBENCH_ROOT` 指向别处（旧版 `CONTROL_WORKBENCH_ROOT` 仍兼容）：

```powershell
$env:STUDY_WORKBENCH_ROOT = (Resolve-Path .\workbench).Path
python .\workbench\05-工具\看板数据.py --out .\workbench\05-工具\看板数据.json --date 2027-10-15
```

## 目录约定

- 插件源码：`plugin/dsh-control-workbench/`；
- 技能：`skills/<skill-name>/SKILL.md`，需要引用文件时放 `references/` 或 `scripts/`；
- 工作台脚本：`workbench/05-工具/`，文件名用中文，保持与现有 CLI 一致；
- 文档：`docs/`，截图放 `assets/screenshots/`；
- 安装器与体检：`scripts/`。

## 修改插件

1. 先读 `plugin/dsh-control-workbench/lib/index.js` 顶部的路径解析与路由常量；
2. 不要在源码里写死个人绝对路径，使用 `STUDY_WORKBENCH_ROOT`（旧 `CONTROL_WORKBENCH_ROOT` 兼容）、`DSH_HOME` 或相对路径；
3. 客户端改动尽量保持零新增运行时依赖，React 由 DSH 注入；
4. 改完运行：

```powershell
node --check plugin/dsh-control-workbench/lib/index.js
node scripts/check.mjs
```

5. 在 DSH 中重启并实机检查五个标签页与设置页开关。

## 修改技能

- 一个技能只做一件事，触发条件写清楚；
- 工作台路径统一用 `$env:STUDY_WORKBENCH_ROOT`（旧版 `CONTROL_WORKBENCH_ROOT` 仍可用）；
- 不编造论文、DOI、招生人数或分数线；不确定的信息写“以官方当年通知为准”；
- 不在技能里要求覆盖用户笔记；新增内容写新文件或追加带日期的小节；
- 改完检查技能目录能被复制到 `$DSH_HOME/skills` 并被 DSH 识别。

## 提交 PR

- 一个 PR 只解决一个主题；
- 说明动机、改动范围、验证方式；
- 涉及 UI 的改动附截图；
- 涉及路径的改动说明 Windows/Linux 差异；
- 不把格式化整个文件的无关改动混进来。

## 代码风格

- JavaScript：ESM、2 空格缩进、单引号（插件现有风格）；
- Python：标准库优先、类型标注可选、文件读写显式 `encoding="utf-8"`；
- Markdown：中文正文，命令用 PowerShell 代码块；
- 不提交生成物（PNG 由脚本生成时，提交源 Markdown 与脚本，不手改 PNG）。
