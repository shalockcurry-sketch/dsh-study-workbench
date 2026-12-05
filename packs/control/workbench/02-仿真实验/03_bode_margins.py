# -*- coding: utf-8 -*-
"""实验 03：Bode 图与稳定裕度 —— 相位裕度、幅值裕度到底怎么读

开环：G(s) = K / (s (s+1) (s+3))，默认 K = 2
运行：python 03_bode_margins.py
输出：out/03_bode_margins.png + 终端裕度表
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
K = 2.0
num = [K]
den = np.polymul([1.0, 0.0], np.polymul([1.0, 1.0], [1.0, 3.0]))   # s(s+1)(s+3)
# -----------------------------------------------------

w = np.logspace(-2, 2, 5000)
w, H = signal.freqs(num, den, worN=w)
mag = np.abs(H)
mag_db = 20 * np.log10(np.maximum(mag, 1e-16))
phase = np.unwrap(np.angle(H)) * 180 / np.pi


def crossing(w, y, level):
    """找 y 穿越 level 的频率（对数频率上线性插值）。"""
    d = y - level
    for i in range(len(d) - 1):
        if d[i] == 0:
            return w[i]
        if d[i] * d[i + 1] < 0:
            lw1, lw2 = np.log10(w[i]), np.log10(w[i + 1])
            frac = d[i] / (d[i] - d[i + 1])
            return 10 ** (lw1 + frac * (lw2 - lw1))
    return None


wc = crossing(w, mag_db, 0.0)
wg = crossing(w, phase, -180.0)
pm = 180.0 + float(np.interp(np.log10(wc), np.log10(w), phase)) if wc else float("nan")
gm_db = -float(np.interp(np.log10(wg), np.log10(w), mag_db)) if wg else float("inf")

print(f"K = {K}")
print(f"cutoff  wc = {wc:.3f} rad/s,  phase = {np.interp(np.log10(wc), np.log10(w), phase):.1f} deg")
print(f"gain crossover wg = {wg:.3f} rad/s, magnitude = {np.interp(np.log10(wg), np.log10(w), mag_db):.1f} dB")
print(f"phase margin PM = {pm:.1f} deg   (要求通常 45~60 deg)")
print(f"gain margin  GM = {gm_db:.1f} dB   (>0 表示稳定)")
print("stability:", "stable" if (pm > 0 and gm_db > 0) else "unstable")

# 若要把 PM 提到 45 度，需要多大的 K？
target_phase = -180.0 + 45.0
w_new = None
for i in range(len(phase) - 1):
    if (phase[i] - target_phase) * (phase[i + 1] - target_phase) < 0:
        lw1, lw2 = np.log10(w[i]), np.log10(w[i + 1])
        frac = (target_phase - phase[i]) / (phase[i + 1] - phase[i])
        w_new = 10 ** (lw1 + frac * (lw2 - lw1))
        break

if w_new:
    den0 = den
    _, H0 = signal.freqs([1.0], den0, worN=np.array([w_new]))
    mag0_db = 20 * np.log10(abs(H0[0]))
    K_req = 10 ** (-mag0_db / 20)
    print(f"\n若要 PM = 45 deg：新的 wc ≈ {w_new:.3f} rad/s，需要 K ≈ {K_req:.2f}（当前 K={K}）")

fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(8, 7), sharex=True)

ax1.semilogx(w, mag_db, lw=1.6)
ax1.axhline(0, color="k", lw=0.8, ls="--")
if wc:
    ax1.plot(wc, 0, "o", ms=6)
    ax1.annotate(f"wc={wc:.2f}", xy=(wc, 0), xytext=(wc * 1.2, 6),
                 arrowprops=dict(arrowstyle="->", lw=0.8), fontsize=8)
ax1.set_ylabel("Magnitude (dB)")
ax1.set_title(f"Bode plot, G(s) = {K:g}/(s(s+1)(s+3))")
ax1.grid(True, which="both", alpha=0.3)

ax2.semilogx(w, phase, lw=1.6)
ax2.axhline(-180, color="k", lw=0.8, ls="--")
if wg:
    ax2.plot(wg, -180, "o", ms=6)
    ax2.annotate(f"wg={wg:.2f}, GM={gm_db:.1f} dB", xy=(wg, -180),
                 xytext=(wg * 1.2, -220), arrowprops=dict(arrowstyle="->", lw=0.8), fontsize=8)
ax2.set_xlabel("Frequency (rad/s)")
ax2.set_ylabel("Phase (deg)")
ax2.grid(True, which="both", alpha=0.3)

fig.tight_layout()
fig.savefig(os.path.join(OUT, "03_bode_margins.png"), dpi=150)
print("\nsaved:", os.path.join(OUT, "03_bode_margins.png"))
print("观察要点：PM 是 wc 处相角与 -180 的差；GM 是 wg 处幅值离 0 dB 的距离。两者都 >0 才稳定。")
