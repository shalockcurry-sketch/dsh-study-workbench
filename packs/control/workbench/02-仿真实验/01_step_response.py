# -*- coding: utf-8 -*-
"""实验 01：二阶系统阶跃响应 —— zeta 如何决定超调与调节时间

运行：python 01_step_response.py
输出：out/01_step_response.png + 终端指标表
"""
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")

import numpy as np
from scipy import signal
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

# ---------------- 参数区（只改这里） ----------------
wn = 2.0                      # 自然频率 rad/s
zetas = [0.2, 0.5, 0.707, 1.0]
T_END = 14.0
# -----------------------------------------------------


def step_metrics(t, y, yss=1.0, band=0.05):
    """从仿真曲线反算超调、峰值时间、调节时间。"""
    peak = float(np.max(y))
    tp = float(t[int(np.argmax(y))])
    overshoot = max(0.0, (peak - yss) / yss * 100.0)
    outside = np.where(np.abs(y - yss) > band * abs(yss))[0]
    ts = float(t[outside[-1]]) if outside.size else 0.0
    if overshoot < 0.1:
        tp = float("nan")          # 无超调时峰值时间无意义
    return overshoot, tp, ts


def theory(zeta, wn):
    if zeta >= 1.0:
        return 0.0, np.nan, np.nan
    wd = wn * np.sqrt(1 - zeta ** 2)
    sigma = np.exp(-zeta * np.pi / np.sqrt(1 - zeta ** 2)) * 100
    tp = np.pi / wd
    ts = 3.5 / (zeta * wn)     # ±5% 误差带
    return sigma, tp, ts


t = np.linspace(0, T_END, 5000)
fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12, 4.4))

print(f"{'zeta':>6} {'sim_sigma%':>11} {'th_sigma%':>10} {'sim_tp':>8} {'th_tp':>8} {'sim_ts':>8} {'th_ts':>8}")
print("-" * 68)
for zeta in zetas:
    num = [wn ** 2]
    den = [1, 2 * zeta * wn, wn ** 2]
    G = signal.TransferFunction(num, den)
    t_sim, y = signal.step(G, T=t)

    os_, tp_s, ts_s = step_metrics(t_sim, y)
    th_s, th_tp, th_ts = theory(zeta, wn)
    print(f"{zeta:6.3f} {os_:11.1f} {th_s:10.1f} {tp_s:8.3f} {th_tp:8.3f} {ts_s:8.3f} {th_ts:8.3f}")

    ax1.plot(t_sim, y, lw=1.6, label=f"zeta={zeta}")
    ax1.plot([0, T_END], [1.05, 1.05], "k--", lw=0.6, alpha=0.5)
    ax1.plot([0, T_END], [0.95, 0.95], "k--", lw=0.6, alpha=0.5)

ax1.set_xlabel("time (s)")
ax1.set_ylabel("output")
ax1.set_title(f"Step response, wn={wn} rad/s")
ax1.legend(fontsize=8)
ax1.grid(True, alpha=0.3)

# 极点位置：同一圆上（wn 固定），zeta 决定角度
theta = np.linspace(0, 2 * np.pi, 200)
ax2.plot(wn * np.cos(theta), wn * np.sin(theta), "k--", lw=0.8, alpha=0.5)
for zeta in zetas:
    if zeta < 1:
        s = -zeta * wn + 1j * wn * np.sqrt(1 - zeta ** 2)
        ax2.plot([s.real, s.real], [s.imag, -s.imag], "o", ms=6, label=f"zeta={zeta}")
    else:
        ax2.plot([-wn], [0], "s", ms=6, label=f"zeta={zeta}")
ax2.axhline(0, color="k", lw=0.6)
ax2.axvline(0, color="k", lw=0.6)
ax2.set_xlabel("Real (1/s)")
ax2.set_ylabel("Imag (1/s)")
ax2.set_title("Closed-loop poles on |s| = wn")
ax2.legend(fontsize=8)
ax2.grid(True, alpha=0.3)

fig.tight_layout()
fig.savefig(os.path.join(OUT, "01_step_response.png"), dpi=150)
print("\nsaved:", os.path.join(OUT, "01_step_response.png"))
print("观察要点：zeta 从 0.2 到 1.0，超调从 ~52% 降到 0；同一 wn 下，zeta 越小振荡越久。")
