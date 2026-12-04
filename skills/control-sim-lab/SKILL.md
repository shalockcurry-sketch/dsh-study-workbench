---
name: control-sim-lab
description: 用 Python（numpy/scipy/matplotlib，可选 python-control）做控制仿真实验：阶跃响应、PID 整定、Bode/Nyquist、根轨迹、离散化、状态空间。产出可复现脚本、图与实验结论，用于课程实验与自控原理验证。
metadata:
  category: study
  tags: [simulation, python, scipy, pid, bode, root-locus, state-space, 实验报告]
---

# 控制仿真实验台

把"纸上推导"变成"屏幕上能看见的曲线"。学生要做的是看懂图并解释它，而不是把脚本跑一遍就算完成。

## 工作约定

- 脚本目录：`$env:CONTROL_WORKBENCH_ROOT\02-仿真实验\`
- 出图目录：同目录下 `out\`（PNG，300 dpi 以内，文件名与脚本同名）
- 运行方式：`python <脚本名>.py`，后台无窗口（`matplotlib.use("Agg")`）
- 图内文字用英文：本机没有中文字体配置，中文标签会变方框
- 每个脚本必须自带：对象参数、实验变量、指标计算、结论打印

## 环境

| 组件 | 状态 | 说明 |
|---|---|---|
| Python | 3.13 | `python` 可直接调用 |
| numpy / scipy / matplotlib | 工作台已装 | 主力工具，API 稳定 |
| python-control | 可选 | `import control`；0.10 起部分返回值改为对象，写法见速查 |
| MATLAB | 本机未检测到 | 需要 `.m` 版本时按 `references/matlab-equivalent.md` 对照改写 |

## 标准实验清单

| 编号 | 实验 | 要回答的问题 |
|---|---|---|
| 01 | 一阶/二阶阶跃响应 | ζ 与 ωn 如何决定超调与快慢？公式与仿真差多少？ |
| 02 | PID 整定与抗扰 | P/I/D 各自改变哪条曲线特征？抗扰与跟踪能同时要吗？ |
| 03 | Bode / Nyquist | 相位裕度、幅值裕度在图上怎么读？与超调是什么关系？ |
| 04 | 根轨迹 | K 变化时闭环极点怎么走？临界 K 出现在哪里？ |
| 05 | 状态空间 | 能控/能观判断；极点配置后响应是否真的变快？ |
| 06 | 离散化 | 同一对象不同采样周期，稳定性与相位裕度怎么变？ |

## 一次实验的流程

1. **先说清楚对象**：传递函数、参数、物理含义（电机？液位？温度？）。
2. **定实验变量**：只改一个参数（ζ、K、T、采样周期），其余固定。变量超过一个，结论就说不清。
3. **写脚本**：对象 → 仿真 → 指标 → 图 → 打印结论。
4. **跑并读图**：先看数量级对不对（超调 20% 还是 200%），再解释形状。
5. **对照理论**：把仿真得到的 σ%、tp、ts 与公式值并列，差 5% 以内算一致；差很大就是模型或公式条件不满足。
6. **落一条结论**：写进实验记录，格式"改动 X → 观察到 Y → 说明 Z"。

## 出图规范

- 时域：横轴时间（s），纵轴幅值，画参考线（稳态值、±5% 误差带）。
- 频域：双对数 Bode，幅值 dB、相位 degree，标出 ωc、ωg 与 γ、Kg。
- 根轨迹：实轴/虚轴等比例，标出开环极点（×）与零点（○），标临界点。
- 一张图只讲一件事，不要三张图挤在一个 figure 里。

## 常见坑

- `signal.step(sys, T=t)` 必须给 `T`，否则只返回 100 个点，曲线毛刺。
- `signal.freqs(num, den, worN=...)` 的 `worN` 建议显式给 `np.logspace`，否则低频段采样不足，ωc 找不准。
- 相位用 `np.angle(H, deg=True)` 会跳变 ±360°，算 γ 前先 `np.unwrap`。
- 闭环用 `signal.feedback(G, H)`；手写 `G/(1+GH)` 时容易把 H 的单位漏掉。
- 中文标签缺字 → 图里全是方框；统一英文。
- 仿真步长过大 → 超调被"抹平"，看起来比理论值小，误判为模型错误。
- 离散仿真别用连续对象直接 `step`，要用 `signal.cont2discrete` 或 `dlsim`。

## 实验报告骨架（测控专业通用）

1. 实验目的（一两句，可验证）
2. 原理与模型（传递函数/状态方程 + 参数来源）
3. 步骤（脚本做了什么，改了哪个参数）
4. 结果（图 + 关键指标表）
5. 与理论对照（误差百分比）
6. 误差分析（模型简化、步长、采样、器件非线性）
7. 结论（能复用到什么场景）

## 与其它技能的分工

- 公式怎么来、判据为什么成立 → `auto-control-theory`
- 传感器、采样、误差合成 → `measurement-signal-foundation`
- 写论文/做课题需要更系统的复现 → `control-research-entry`

## 参考

- `references/python-sim-cheatsheet.md`：scipy 与 python-control 的常用代码片段（含指标计算与裕度手算）。
- `references/matlab-equivalent.md`：MATLAB/Simulink 对照写法，换机器或课程要求 MATLAB 时用。
