---
name: sim-lab
description: 任意专业的仿真、数值实验、数据处理与出图。用户要“跑个仿真”“验证一下”“画图”“处理实验数据”“复现论文图”时使用。先检查工作台与环境，不假设有 MATLAB；默认 Python。
metadata:
  category: study
---

# 仿真实验（通用）

## 开工前

1. 读 `05-工具\工作台配置.json`，确认当前专业和实验目录。
2. 检查 Python 与依赖：`python -c "import numpy, matplotlib; print(numpy.__version__, matplotlib.__version__)"`。
3. 需要 `scipy`、`pandas`、`control`、`sympy` 等时再单独检查；缺库先说明安装命令，不要假装已装。
4. 没有 MATLAB 就统一用 Python；用户坚持 MATLAB 时说明本机是否可用。

## 目录约定

- 脚本放 `02-仿真实验\`，文件名 `序号-主题.py`。
- 图片/数据输出到 `02-仿真实验\out\`，不弹窗。
- 脚本顶部集中参数；图内默认英文，避免中文字体缺失。
- 不覆盖已有脚本；结构性改动先复制 `_v2`。

## 工作流

1. **写清模型**：输入、输出、假设、单位、参数范围。
2. **先跑最小版本**：一个参数、一个图，确认能跑通。
3. **再做扫描/对比**：固定随机种子；记录每个参数。
4. **核对数量级**：与解析解、极限情况或论文图对比；差 5% 以内算一致，否则先查模型和步长。
5. **交付**：脚本 + 图 + 一段“改动 → 观察 → 解释”。

## 代码模板

```python
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

# ===== 参数 =====
N = 1000
dt = 0.01

# ===== 模型 =====
# TODO: 在这里写状态更新或解析式

# ===== 出图 =====
fig, ax = plt.subplots(figsize=(6, 4), dpi=160)
# ax.plot(...)
ax.set_xlabel("Time (s)")
ax.set_ylabel("Value")
ax.grid(True, alpha=0.3)
fig.tight_layout()
fig.savefig("out/result.png")
```

## 数据实验

- CSV/Excel 先看列名、缺失、单位、异常值；不要直接丢进模型。
- 清洗规则写进脚本或单独 `清洗说明.md`，保证可复现。
- 图注写清样本量、误差棒含义、平滑方法。

## 交付检查

- 脚本能从干净目录跑通。
- 图有坐标轴、单位、图例、标题。
- 结果有数量级核对，不只贴一张图。
- 不把用户实验数据改成“理想值”。
