# 专业包

专业包 = **一套完整的工作台模板 + 一组可选技能 + 可选预设**。通用核心不预设专业；专业内容以包的形式安装。

## 已内置

| 包 | 适合 | 安装 |
|---|---|---|
| `control` | 自动化/测控→控制考研 | `node scripts/install.mjs --pack control` |

`control` 包内还保留一个专用预设（`preset/control-study-workbench`）：它调的是本包自带的 7 个控制技能（`control-*`、`auto-control-theory`、`measurement-signal-foundation`），开关名与环境变量已对齐 v1.0.0（`pack` 取代旧的 `measurement`，`STUDY_WORKBENCH_ROOT` 取代旧的 `CONTROL_WORKBENCH_ROOT`）。新安装默认用通用预设，想要控制专用的每日闭环时再切到它。

## 包目录约定

```
packs/<id>/
  pack.json          # 清单：id / name / skills / workbench / preset
  workbench/         # 完整工作台模板（会复制到工作台根目录）
  skills/            # 该包附带的技能（复制到 DSH skills）
  preset/            # 可选：该包的人设预设
```

## 自己做一个专业包

1. 复制 `workbench/` 为起点，改科目目录和 `05-工具/工作台配置.json`。
2. 把专业特有的技能放进 `skills/`。
3. 写 `pack.json`，至少包含 `id`、`name`、`workbench`。
4. 运行 `node scripts/install.mjs --pack <id> --root <新目录>` 验证。

也可以直接运行 `node scripts/new-major.mjs 法学`，生成一个最小专业包骨架。
