# 安装与升级

## 1. 前置检查

| 依赖 | 版本/说明 | 检查命令 |
|---|---|---|
| Windows | 10/11；脚本默认按 Windows 路径写 | — |
| DSH Desktop | `>= 0.2.2-rc.3`，至少启动过一次 | 打开 DSH，确认 `%USERPROFILE%\.dsh\profiles\desktop` 存在 |
| Node.js | 18+ | `node --version` |
| Python | 3.10+ | `python --version` 或 `py -3 --version` |
| Git | 任意较新版本 | `git --version` |

## 2. 一键安装

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-study-workbench.git
cd dsh-study-workbench
node scripts/install.mjs
```

默认值：

- 工作台：`%USERPROFILE%\study-workbench`
- 插件：junction 到 `plugin/dsh-control-workbench`
- 技能：`%USERPROFILE%\.dsh\skills`
- 预设：`%USERPROFILE%\.dsh\.agent-presets\study-workbench`
- 指针：`%USERPROFILE%\.dsh\study-workbench-root.txt`（同时写旧指针 `control-workbench-root.txt`）

安装器不会覆盖已有工作台；要覆盖先备份：

```powershell
node scripts/install.mjs --force-workbench
```

## 3. 安装控制专业包

```powershell
node scripts/install.mjs --pack control
```

默认安装到 `%USERPROFILE%\study-workbench-control`，包含：

- `packs/control/workbench` 的完整控制模板；
- 7 个控制技能；
- 通用预设（控制专用旧预设保留在仓库里，不默认安装）。

装到指定目录：

```powershell
node scripts/install.mjs --pack control --root "$env:USERPROFILE\study-workbench-control"
```

目标目录已存在时保留原文件；控制包不会合并进通用模板。

## 4. 安装后动作

1. **完全退出 DSH**（窗口 + 托盘），再重开。
2. 新建会话，在模式里选「学习工作台教练」。
3. 右侧栏应出现「学习」标签页；设置页应出现「学习设置」。
4. 跑一次体检：

```powershell
node scripts/check.mjs
```

5. 设置环境变量（可选，便于命令行）：

```powershell
setx STUDY_WORKBENCH_ROOT "%USERPROFILE%\study-workbench"
```

旧脚本仍读 `CONTROL_WORKBENCH_ROOT`，安装器会双写指针文件；新脚本优先读 `STUDY_WORKBENCH_ROOT`。

## 5. 生成自己的专业包

```powershell
node scripts/new-major.mjs 法学
# 或指定 id / 目录
node scripts/new-major.mjs 机械 --id mech --dir 01-机械设计
node scripts/install.mjs --pack mech
```

生成后改：

- `packs/<id>/workbench/05-工具/工作台配置.json`：专业、科目、考试日期；
- `packs/<id>/workbench/01-<专业>/知识地图.md`：章节表；
- `packs/<id>/workbench/01-<专业>/错题本.md`：错因分类可保留通用版；
- 如需要，加 `packs/<id>/skills/` 与 `pack.json` 的 `skills` 数组。

## 6. 手动安装（脚本不适用时）

1. 复制 `workbench/` 到目标目录。
2. 在 DSH profile 的 `package.json` 加入：
   ```json
   "dependencies": { "dsh-control-workbench": "link:D:/path/to/plugin/dsh-control-workbench" },
   "dsh": { "profile": { "bundles": ["dsh-control-workbench"] } }
   ```
3. 在 `node_modules` 建 junction 指向插件目录。
4. 复制 `skills/*` 到 `%USERPROFILE%\.dsh\skills`。
5. 复制 `preset/study-workbench` 到 `%USERPROFILE%\.dsh\.agent-presets\study-workbench`，并在 profile 的 `cordis.patch.yml` 加 preset 声明。
6. 写 `%USERPROFILE%\.dsh\study-workbench-root.txt`。

手动安装容易漏开关声明；优先用安装器。

## 7. 升级

```powershell
git pull
node scripts/install.mjs --skip-workbench
```

- `--skip-workbench` 不会动现有工作台；
- 插件是 junction，`git pull` 后重启 DSH 即生效；
- 预设默认不覆盖，要更新加 `--force-preset`（会先备份）。

旧版升级到 v1.0：

1. 旧工作台不需要迁移，插件会按 `01-自动控制原理` 回退；
2. 想用通用模板：新建一个工作台，或把旧目录的 `工作台配置.json` 指向现有科目；
3. 想用控制包：`node scripts/install.mjs --pack control --root <新目录>`，不要覆盖旧台账。

## 8. 卸载

1. 从 profile 的 `package.json` 移除 `dsh-control-workbench` 依赖与 `bundles` 项；
2. 删除 `node_modules/dsh-control-workbench` junction；
3. 删除 `.agent-presets/study-workbench` 与 `cordis.patch.yml` 里的 preset 声明；
4. 删除 `skills/` 下的通用技能（保留你自己装的技能）；
5. 工作台目录由你决定是否保留——**不要默认删用户笔记**。

## 9. 常见问题

**Q：安装器说找不到 profile？**
先启动一次 DSH；或用 `--dsh-home` / `--profile` 指向实际目录。

**Q：右侧栏没有「学习」？**
完全退出 DSH（含托盘）再开；检查 profile 的 `bundles` 是否含 `dsh-control-workbench`。

**Q：看板打不开 / 数据为空？**
在工作台跑：
```powershell
python 05-工具\看板数据.py --out 05-工具\看板数据.json
python 05-工具\笔记.py build
```
再点面板「刷新」。

**Q：控制包和通用模板能装在同一个目录吗？**
不建议。它们是两套完整模板；装同一目录会保留先到的文件，后面的不覆盖，容易混。用不同 `--root`。

**Q：旧版控制工作台会被破坏吗？**
不会。插件优先读 `工作台配置.json`；没有则回退旧路径。安装器也不覆盖已有工作台。
