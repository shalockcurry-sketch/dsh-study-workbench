# 安装与升级

## 1. 前置检查

| 依赖 | 版本/说明 | 检查命令 |
| --- | --- | --- |
| DSH 桌面版 | `>= 0.2.2-rc.3`，带右侧栏与自定义预设能力 | 启动 DSH，确认设置页有「插件」与「模式」 |
| Node.js | 18 或更高 | `node --version` |
| Python | 3.10 或更高 | `python --version` |
| Python 科学栈 | `numpy`、`scipy`、`matplotlib`；控制实验另需 `control` | `python -c "import numpy, scipy, matplotlib"` |

> 当前验证环境是 Windows 10/11 + PowerShell 7。Linux/macOS 可以运行 Python/Node 脚本，但安装器里的 junction、`setx` 等命令需要替换。

## 2. 一键安装

```powershell
git clone https://github.com/shalockcurry-sketch/dsh-control-study-workbench.git
cd dsh-control-study-workbench
node scripts/install.mjs
```

默认路径：

- 工作台：`%USERPROFILE%\study-workbench`
- DSH 家目录：`%USERPROFILE%\.dsh`
- profile：`desktop`

自定义：

```powershell
node scripts/install.mjs `
  --workbench "D:\我的学习工作台" `
  --dsh-home "%USERPROFILE%\.dsh" `
  --profile desktop
```

可选参数：

| 参数 | 作用 |
| --- | --- |
| `--skip-plugin` | 只复制工作台与技能，不登记插件 |
| `--skip-preset` | 不安装「控制学习教练」预设 |
| `--force-preset` | 覆盖已存在的预设目录（先备份为 `.bak-时间戳`） |
| `--workbench <path>` | 指定工作台根目录 |
| `--dsh-home <path>` | 指定 DSH 家目录 |
| `--profile <name>` | 指定 profile，默认 `desktop` |

安装器不会覆盖已有的工作台笔记；如果目标目录已经存在，会保留原文件并打印提示。

## 3. 安装后动作

1. **完全退出 DSH**：关闭窗口，并从托盘退出；只关窗口不算。
2. 重新打开 DSH。
3. 新建会话，在模式选择器里选 **「控制学习教练」**。
4. 打开右侧栏，确认有五个标签：控制学习、每日学习、学习资源、网课、Vibe 学习。
5. 进入设置 →「控制设置」，逐项确认开关。

建议设置环境变量，后续命令行更短：

```powershell
setx CONTROL_WORKBENCH_ROOT "%USERPROFILE%\study-workbench"
```

设置后要新开一个终端才生效。也可以临时设置：

```powershell
$env:CONTROL_WORKBENCH_ROOT = "$env:USERPROFILE\study-workbench"
```

## 4. 手动安装

如果 `scripts/install.mjs` 因 DSH 目录结构差异失败：

1. 复制 `workbench/` 到工作台目录，例如 `%USERPROFILE%\study-workbench`；
2. 在 `%USERPROFILE%\.dsh\control-workbench-root.txt` 写入工作台绝对路径；
3. 把 `plugin/dsh-control-workbench` 链接到 `%USERPROFILE%\.dsh\profiles\desktop\node_modules\dsh-control-workbench`；
4. 编辑 `%USERPROFILE%\.dsh\profiles\desktop\package.json`：
   - `dependencies` 增加 `"dsh-control-workbench": "link:<插件绝对路径>"`；
   - `dsh.profile.bundles` 增加 `"dsh-control-workbench"`；
5. 把 `skills/*` 复制到 `%USERPROFILE%\.dsh\skills`；
6. 把 `preset/control-study-workbench` 复制到 `%USERPROFILE%\.dsh\.agent-presets\control-study-workbench`；
7. 参照 `preset/control-study-workbench/agent.cordis.yml`，在 profile 的 `cordis.patch.yml` 里加入 `preset-control-study-workbench` 的 `insert` 声明；
8. 重启 DSH。

## 5. 升级

```powershell
git pull
node scripts/install.mjs
```

- 插件是 junction 链接，`git pull` 后重启 DSH 即生效；
- 工作台模板不会覆盖已有目录；如需同步工具脚本，手动比较 `workbench/05-工具/` 与你的工作台，先备份再替换；
- 预设默认不覆盖。需要更新人设时加 `--force-preset`，安装器会先备份旧目录；
- 升级前建议备份整个工作台，尤其是 `05-工具/*.csv`、`*.json` 与 `01-自动控制原理/错题本.md`。

## 6. 卸载

1. 从 profile 的 `package.json` 删除 `dsh-control-workbench` 依赖与 bundle 项；
2. 删除 `node_modules/dsh-control-workbench` 链接；
3. 删除 `%USERPROFILE%\.dsh\.agent-presets\control-study-workbench`；
4. 按需删除 `%USERPROFILE%\.dsh\skills\control-*` 与 `auto-control-theory`、`measurement-signal-foundation`；
5. 工作台目录默认保留，确认不需要后再手动删除。

## 7. 常见问题

**Q：重启后右侧栏没有五个标签。**  
先确认 `package.json` 的 `dsh.profile.bundles` 含 `dsh-control-workbench`，且 `node_modules/dsh-control-workbench` 指向本仓库。再检查 DSH 是否是 `>= 0.2.2-rc.3`。

**Q：插件设置页没有「控制设置」。**  
确认插件已被 DSH 加载；某些 profile 需要重新应用 bundle 或重启两次。查看 DSH 日志中的插件加载错误。

**Q：看板一直显示“正在读取数据”。**  
在工作台根目录运行：

```powershell
python 05-工具\看板数据.py --out 05-工具\看板数据.json
```

看输出是否有 Python 依赖或路径错误。插件会用这个文件作为看板数据源。

**Q：`python` 命令找不到。**  
安装 Python 时勾选 “Add Python to PATH”，或把 `PYTHON` 环境变量指向 `python.exe`。

**Q：仿真脚本报 `No module named control`。**  
运行 `python -m pip install control`；只做基础绘图时，NumPy/SciPy/Matplotlib 已足够。

**Q：预设插入后 DSH 启动失败。**  
把 `cordis.patch.yml` 恢复为安装器生成的 `.bak-时间戳` 备份，检查 YAML 缩进；预设的 `plugins:` 列表必须保持 10 个空格缩进。
