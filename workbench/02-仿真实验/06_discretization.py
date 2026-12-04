# -*- coding: utf-8 -*-
"""实验 06：采样周期如何吃掉稳定裕度

对象 G(s) = 4/(s^2+1.2s+4)，控制器 PID(6, 6, 1.5)，整条开环一起零阶保持离散化。
运行：python 06_discretization.py
输出：out/06_discretization.png + 终端对照表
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
plant_num = [4.0]
plant_den = [1.0, 1.2, 4.0]
Kp, Ki, Kd, TAU = 6.0, 6.0, 1.5, 0.02
T_LIST = [0.02, 0.1, 0.2, 0.4]
T_SIM = 12.0
# -----------------------------------------------------

ctrl_num = [Kp * TAU + Kd, Kp + Ki * TAU, Ki]
ctrl_den = [TAU, 1.0, 0.0]
open_num = np.polymul(ctrl_num, plant_num)
open_den = np.polymul(ctrl_den, plant_den)


def mag_phase(w, num, den, T):
    z = np.exp(1j * w * T)
    H = np.polyval(num, z) / np.polyval(den, z)
    mag_db = 20 * np.log10(np.maximum(np.abs(H), 1e-16))
    phase = np.unwrap(np.angle(H)) * 180 / np.pi
    return mag_db, phase


def crossing(w, y, level):
    d = y - level
    for i in range(len(d) - 1):
        if d[i] * d[i + 1] < 0:
            lw1, lw2 = np.log10(w[i]), np.log10(w[i + 1])
            frac = d[i] / (d[i] - d[i + 1])
            return 10 ** (lw1 + frac * (lw2 - lw1))
    return None


def pm_of(num, den, T, w_max):
    w = np.logspace(-3, np.log10(w_max), 3000)
    mdb, ph = mag_phase(w, num, den, T)
    wc = crossing(w, mdb, 0.0)
    if wc is None:
        return None, None
    return 180 + float(np.interp(np.log10(wc), np.log10(w), ph)), wc


# 连续域参考（T→0 的极限）：用 s = jw 直接算
def pm_continuous(num, den, w_max):
    w = np.logspace(-3, np.log10(w_max), 3000)
    _, H = signal.freqs(num, den, worN=w)
    mdb = 20 * np.log10(np.maximum(np.abs(H), 1e-16))
    ph = np.unwrap(np.angle(H)) * 180 / np.pi
    wc = crossing(w, mdb, 0.0)
    return (180 + float(np.interp(np.log10(wc), np.log10(w), ph)), wc) if wc else (None, None)


pm_c, wc_c = pm_continuous(open_num, open_den, 200.0)
print(f"continuous: PM = {pm_c:.1f} deg at wc = {wc_c:.2f} rad/s\n")

print(f"{'T':>6} {'max|z|':>8} {'PM(deg)':>9} {'overshoot%':>11} {'ts(s)':>7} {'verdict':>9}")
print("-" * 56)

fig, ax = plt.subplots(figsize=(8.6, 4.8))
for T in T_LIST:
    num_d, den_d, _ = signal.cont2discrete((open_num, open_den), T, method="zoh")
    num_d = np.asarray(num_d, dtype=float).ravel()
    den_d = np.asarray(den_d, dtype=float).ravel()

    cl_den = den_d + num_d
    poles = np.roots(cl_den)
    zmax = float(np.max(np.abs(poles)))

    n_steps = int(T_SIM / T)
    u = np.ones(n_steps)
    y = signal.lfilter(num_d, cl_den, u)
    t = np.arange(n_steps) * T

    peak = float(np.max(y)) if np.isfinite(y).all() else float("inf")
    overshoot = max(0.0, (peak - 1.0) * 100) if np.isfinite(peak) else float("inf")
    outside = np.where(np.abs(y - 1.0) > 0.05)[0]
    ts = float(t[outside[-1]]) if outside.size else 0.0

    pm, wc = pm_of(num_d, den_d, T, np.pi / T)
    verdict = "stable" if zmax < 1 else "UNSTABLE"
    pm_s = f"{pm:9.1f}" if pm is not None else "      n/a"
    os_s = f"{overshoot:11.1f}" if zmax < 1 else "        n/a"
    ts_s = f"{ts:7.2f}" if zmax < 1 else "    n/a"
    print(f"{T:6.3f} {zmax:8.3f} {pm_s} {os_s} {ts_s} {verdict:>9}")

    if zmax < 1:
        ax.plot(t, y, lw=1.5, label=f"T={T}s (PM={pm:.0f} deg)" if pm else f"T={T}s")
    else:
        ax.plot([], [], "--", lw=1.2, label=f"T={T}s (unstable, |z|max={zmax:.2f})")

ax.axhline(1.0, color="k", lw=0.6, ls="--")
ax.set_xlabel("time (s)")
ax.set_ylabel("output")
ax.set_title("Effect of sampling period on closed-loop response")
ax.legend(fontsize=8)
ax.grid(True, alpha=0.3)
ax.set_ylim(-0.3, 2.2)
fig.tight_layout()
fig.savefig(os.path.join(OUT, "06_discretization.png"), dpi=150)

print("\nsaved:", os.path.join(OUT, "06_discretization.png"))
print("观察要点：T 从 0.02 增到 0.4，零阶保持器的等效延迟(~T/2)让相位裕度下降，超调变大，最后失稳。")
