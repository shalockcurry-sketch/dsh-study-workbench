# -*- coding: utf-8 -*-
"""实验 04：根轨迹 —— K 从 0 增大时闭环极点怎么走

开环：G(s) = K / (s (s+2) (s+4))
运行：python 04_root_locus.py
输出：out/04_root_locus.png + 终端关键点
"""
import os
import sys

sys.stdout.reconfigure(encoding="utf-8")

import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "out")
os.makedirs(OUT, exist_ok=True)

# ---------------- 参数区（只改这里） ----------------
num = [1.0]
den = np.polymul([1.0, 0.0], np.polymul([1.0, 2.0], [1.0, 4.0]))   # s(s+2)(s+4)
K_MAX = 60.0
N_K = 800
# -----------------------------------------------------


def char_poly(num, den, K):
    num, den = np.atleast_1d(num), np.atleast_1d(den)
    n = max(num.size, den.size)
    num_p = np.pad(num, (n - num.size, 0))
    den_p = np.pad(den, (n - den.size, 0))
    return den_p + K * num_p


K_list = np.linspace(0, K_MAX, N_K)
roots = np.array([np.roots(char_poly(num, den, k)) for k in K_list])

# 按最近邻把根串成分支，便于画连续曲线
branches = [[r] for r in roots[0]]
for rs in roots[1:]:
    remaining = list(rs)
    for b in branches:
        last = b[-1]
        j = int(np.argmin([abs(x - last) for x in remaining]))
        b.append(remaining.pop(j))

fig, ax = plt.subplots(figsize=(6.4, 6.4))
for b in branches:
    b = np.array(b)
    ax.plot(b.real, b.imag, lw=1.6)

poles = np.roots(den)
ax.plot(poles.real, poles.imag, "x", ms=9, mew=2, label="open-loop poles")
ax.plot([0, 0], [0, 0], "x", ms=9, mew=2)
ax.axhline(0, color="k", lw=0.7)
ax.axvline(0, color="k", lw=0.7)

# 渐近线：n-m = 3，交点 -2，角度 60/180/300
sigma_a = (0 + (-2) + (-4)) / 3
for ang in [60, 180, 300]:
    rad = np.deg2rad(ang)
    xs = np.array([sigma_a - 12 * np.cos(rad), sigma_a + 12 * np.cos(rad)])
    ys = np.array([-12 * np.sin(rad), 12 * np.sin(rad)])
    ax.plot(xs, ys, "k--", lw=0.7, alpha=0.5)

# 临界 K：最大实部首次穿过 0
max_real = np.array([r.real.max() for r in roots])
cross_idx = np.where(max_real > 0)[0]
if cross_idx.size:
    i = int(cross_idx[0])
    k_crit = K_list[i]
    w_crit = abs(roots[i][np.argmax(roots[i].real)].imag)
    ax.plot([0], [w_crit], "ro", ms=7)
    ax.plot([0], [-w_crit], "ro", ms=7)
    ax.annotate(f"K≈{k_crit:.2f}\njw=±{w_crit:.2f}", xy=(0, w_crit),
                xytext=(1.2, w_crit + 1.6), fontsize=9,
                arrowprops=dict(arrowstyle="->", lw=0.8))
else:
    k_crit, w_crit = None, None

# 分离点：dK/ds = 0 → 3s^2 + 12s + 8 = 0
sep = np.roots([3.0, 12.0, 8.0])
sep_valid = [s.real for s in sep if abs(s.imag) < 1e-9 and s.real < 0 and s.real > -2]
for s in sep_valid:
    ax.plot([s], [0], "gs", ms=6)
    ax.annotate(f"breakaway {s:.2f}", xy=(s, 0), xytext=(s - 2.2, 1.0), fontsize=8)

ax.set_xlabel("Real (1/s)")
ax.set_ylabel("Imag (1/s)")
ax.set_title("Root locus: G(s) = K / (s(s+2)(s+4))")
ax.grid(True, alpha=0.3)
ax.set_xlim(-6, 2)
ax.set_ylim(-6, 6)

fig.tight_layout()
fig.savefig(os.path.join(OUT, "04_root_locus.png"), dpi=150)

print(f"open-loop poles: {np.round(poles, 3)}")
print(f"asymptote center: {sigma_a:.3f}, angles: 60 / 180 / 300 deg")
print(f"breakaway points (valid): {[round(x, 3) for x in sep_valid]}  (dK/ds roots: {np.round(sep, 3)})")
print(f"numerical critical K ≈ {k_crit:.2f}, crossing at jw = ±{w_crit:.2f}")
print("theory: Routh on s^3 + 6s^2 + 8s + K = 0 → K_crit = 6*8 = 48, w = sqrt(8) = 2.828")
print("\nsaved:", os.path.join(OUT, "04_root_locus.png"))
